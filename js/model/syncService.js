/**
 * Application Service for F06 Inbound Hospital System Synchronisation (UC-12).
 * Implements auth-first handshake, schema & timestamp validation, field ownership,
 * event deduplication, conflict quarantine, atomic commit, and last-success preservation.
 */
import {
  DischargeStatus,
  SyncConflictRecord,
  SyncEventOutcome,
  SyncRunSummary,
} from './entities.js';

const DISCHARGE_CODE_MAP = Object.freeze({
  PLANNED: DischargeStatus.PLANNED,
  IN_PROGRESS: DischargeStatus.IN_PROGRESS,
  DISCHARGED: DischargeStatus.DISCHARGED,
  CANCELLED: DischargeStatus.CANCELLED,
});

export class SynchronisationService {
  constructor({
    syncRepo,
    bedRepo,
    dischargeRepo,
    syncAdapter,
    authGuard,
    unitOfWork,
    auditService,
    failureLogger,
    simConfig,
  }) {
    this.syncRepo = syncRepo;
    this.bedRepo = bedRepo;
    this.dischargeRepo = dischargeRepo;
    this.syncAdapter = syncAdapter;
    this.authGuard = authGuard;
    this.unitOfWork = unitOfWork;
    this.auditService = auditService;
    this.failureLogger = failureLogger;
    this.simConfig = simConfig;
  }

  getOverview(session) {
    this.authGuard.requirePermission(session, 'sync:execute');
    return {
      connections: this.syncRepo.getConnections(),
      ownershipRules: this.syncRepo.getFieldOwnershipRules(),
      lastSyncSuccessUtc: this.unitOfWork.store.lastSyncSuccessUtc,
      summaries: [...this.unitOfWork.store.syncSummaries],
      conflicts: [...this.unitOfWork.store.syncConflicts],
      rejectedEvents: [...this.unitOfWork.store.rejectedEvents],
    };
  }

  isDuplicate(eventKey, draft, seenInBatch) {
    return this.syncRepo.hasAppliedEventKey(eventKey, draft) || seenInBatch.has(eventKey);
  }

  validateEvent(ev, draft) {
    const parsedTime = Date.parse(ev.sourceUpdatedAtUtc);
    if (Number.isNaN(parsedTime)) {
      return { valid: false, reason: `Unparseable sourceUpdatedAtUtc "${ev.sourceUpdatedAtUtc}".` };
    }
    if (ev.targetType === 'Discharge') {
      const mappedState = DISCHARGE_CODE_MAP[ev.payload.dischargeState];
      const stay = this.dischargeRepo.findById(ev.payload.stayId, draft);
      if (!mappedState || !stay) {
        return { valid: false, reason: 'Unknown stay ID or unmapped dischargeState.' };
      }
      return { valid: true, mappedState, stay };
    }
    if (ev.targetType === 'Bed') {
      const bed = this.bedRepo.findById(ev.payload.bedId, draft);
      if (!bed) {
        return { valid: false, reason: 'Unknown bed identifier.' };
      }
      return { valid: true, bed };
    }
    return { valid: false, reason: `Unsupported sync targetType "${ev.targetType}".` };
  }

  checkOwnership(fieldPath, expectedOwner, ownershipRules) {
    const ownerRule = ownershipRules.find((r) => r.fieldPath === fieldPath);
    return !ownerRule || ownerRule.authoritativeOwner === expectedOwner;
  }

  classifyEvent(ev, runId, draft, seenInBatch, ownershipRules, summary, acceptedOps) {
    // Deduplication check across previously applied keys and current batch (FR-47)
    if (this.isDuplicate(ev.eventKey, draft, seenInBatch)) {
      ev.outcome = SyncEventOutcome.DUPLICATE_SKIPPED;
      ev.reason = 'Event key already applied (idempotent skip).';
      summary.duplicateCount += 1;
      return;
    }

    const validation = this.validateEvent(ev, draft);
    if (!validation.valid) {
      ev.outcome = SyncEventOutcome.REJECTED;
      ev.reason = validation.reason;
      summary.rejectedCount += 1;
      this.syncRepo.addRejectedEvent({ runId, ...ev }, draft);
      return;
    }

    if (ev.targetType === 'Discharge') {
      const { mappedState, stay } = validation;
      if (!this.checkOwnership('Discharge.status', 'PatientStayADT', ownershipRules)) {
        ev.outcome = SyncEventOutcome.CONFLICT_REVIEW;
        ev.reason = 'Non-authoritative source for Discharge.status.';
        summary.conflictCount += 1;
        this.syncRepo.addConflict(new SyncConflictRecord({
          conflictId: `CONF-${draft.syncConflicts.length + 1}`,
          runId,
          eventKey: ev.eventKey,
          entityType: 'HospitalStay',
          entityId: stay.stayId,
          field: 'dischargeStatus',
          incomingValue: mappedState,
          currentValue: stay.dischargeStatus,
          sourceSystem: ev.sourceSystem,
          receivedAtUtc: ev.sourceUpdatedAtUtc,
          reason: ev.reason,
        }), draft);
        return;
      }

      if (stay.dischargeStatus === 'Discharged' || stay.dischargeStatus === 'Cancelled') {
        ev.outcome = SyncEventOutcome.CONFLICT_REVIEW;
        ev.reason = `Incoming state ${mappedState} conflicts with terminal local status ${stay.dischargeStatus}.`;
        summary.conflictCount += 1;
        this.syncRepo.addConflict(new SyncConflictRecord({
          conflictId: `CONF-${draft.syncConflicts.length + 1}`,
          runId,
          eventKey: ev.eventKey,
          entityType: 'HospitalStay',
          entityId: stay.stayId,
          field: 'dischargeStatus',
          incomingValue: mappedState,
          currentValue: stay.dischargeStatus,
          sourceSystem: ev.sourceSystem,
          receivedAtUtc: ev.sourceUpdatedAtUtc,
          reason: ev.reason,
        }), draft);
        return;
      }

      const before = { ...stay };
      stay.dischargeStatus = mappedState;
      if (ev.payload.plannedAt) stay.plannedAtUtc = ev.payload.plannedAt;
      stay.version += 1;
      stay.updatedAtUtc = new Date().toISOString();
      stay.updatedBy = `sync:${ev.sourceSystem}`;
      this.dischargeRepo.save(stay, draft);
      this.auditService.recordChange(draft, `sync:${ev.sourceSystem}`, 'HospitalStay', stay.stayId, before, stay, `Sync ${ev.eventKey}`);
      this.syncRepo.markEventApplied(ev.eventKey, draft);
      seenInBatch.add(ev.eventKey);
      ev.outcome = SyncEventOutcome.ACCEPTED;
      summary.acceptedCount += 1;
      acceptedOps.push(ev.eventKey);
    } else if (ev.targetType === 'Bed') {
      const { bed } = validation;
      if (!this.checkOwnership('Bed.status', 'BedManagement', ownershipRules)) {
        ev.outcome = SyncEventOutcome.CONFLICT_REVIEW;
        ev.reason = `Non-authoritative source (${ev.sourceSystem}) or newer local ward edit exists; local value "${bed.status}" preserved.`;
        summary.conflictCount += 1;
        this.syncRepo.addConflict(new SyncConflictRecord({
          conflictId: `CONF-${draft.syncConflicts.length + 1}`,
          runId,
          eventKey: ev.eventKey,
          entityType: 'Bed',
          entityId: bed.bedId,
          field: 'status',
          incomingValue: ev.payload.bedState,
          currentValue: bed.status,
          sourceSystem: ev.sourceSystem,
          receivedAtUtc: ev.sourceUpdatedAtUtc,
          reason: ev.reason,
        }), draft);
      }
    }
  }

  executeSync(session, connectionId) {
    this.authGuard.requirePermission(session, 'sync:execute');
    const connection = this.syncRepo.getConnections().find((c) => c.connectionId === connectionId);
    const runId = `SYNC-${String(this.unitOfWork.store.syncSummaries.length + 1).padStart(4, '0')}`;
    const summary = new SyncRunSummary({
      runId,
      connectionId: connectionId || 'UNKNOWN',
      startedAtUtc: new Date().toISOString(),
      status: 'Running',
    });

    // Step 1: Authenticate BEFORE requesting operational records (FR-45 / AC-45)
    let authToken;
    try {
      authToken = this.syncAdapter.authenticate(connection);
    } catch (err) {
      summary.status = 'Failed (Authentication)';
      summary.completedAtUtc = new Date().toISOString();
      summary.errorMessage = err.message;
      summary.lastSuccessUpdated = false;
      this.failureLogger.logEvent('EXTERNAL_FAIL', session.userId, `SyncAuth:${connectionId}`, err.message);
      this.unitOfWork.store.syncSummaries.unshift(summary);
      return { summary, error: err };
    }

    // Step 2: Retrieve operational records
    let events;
    try {
      events = this.syncAdapter.fetchOperationalEvents(connection, authToken);
    } catch (err) {
      summary.status = 'Failed (Retrieval interrupted)';
      summary.completedAtUtc = new Date().toISOString();
      summary.errorMessage = err.message;
      summary.lastSuccessUpdated = false;
      this.failureLogger.logEvent('EXTERNAL_FAIL', session.userId, `SyncFetch:${connectionId}`, err.message);
      this.unitOfWork.store.syncSummaries.unshift(summary);
      return { summary, error: err };
    }

    // Step 3: Validate, classify & deduplicate in an atomic transaction
    const ownershipRules = this.syncRepo.getFieldOwnershipRules();
    const seenInBatch = new Set();

    const executeBatch = () => {
      return this.unitOfWork.runTransaction(session.userId, `SyncRun:${runId}`, (draft) => {
        const acceptedOps = [];
        for (const ev of events) {
          this.classifyEvent(ev, runId, draft, seenInBatch, ownershipRules, summary, acceptedOps);
        }

        summary.status = 'Completed';
        summary.completedAtUtc = new Date().toISOString();
        summary.lastSuccessUpdated = true;
        draft.lastSyncSuccessUtc = summary.completedAtUtc;
        this.syncRepo.saveRunSummary(summary, draft);
        return { summary, acceptedOps };
      });
    };

    try {
      if (this.simConfig.syncScenario === 'commit-fail') {
        this.simConfig.failNextPersistence = true;
      }
      return executeBatch();
    } catch (err) {
      summary.status = 'Failed (Commit rolled back)';
      summary.completedAtUtc = new Date().toISOString();
      summary.failedCount = summary.acceptedCount || 1;
      summary.acceptedCount = 0;
      summary.lastSuccessUpdated = false;
      summary.errorMessage = err.message;
      // Record failed summary cleanly outside rolled-back operational draft, preserving lastSyncSuccessUtc!
      this.unitOfWork.store.syncSummaries.unshift(summary);
      return { summary, error: err };
    }
  }
}
