/**
 * Application Services for F01 (Beds), F02 (Discharges), F03 (Staffing),
 * F04 (Critical Equipment), and F06 Reference Administration (UC-11).
 */
import {
  ConcurrencyError,
  ExternalServiceError,
  ReferenceCategory,
  ReferenceItem,
  StaffingLevel,
  ValidationError,
} from './entities.js';
import {
  validateBedTransition,
  validateDischargeTransition,
  validateEquipmentUpdate,
  validateStaffingCount,
} from './validationRules.js';

export class BedService {
  constructor({ bedRepo, refRepo, authGuard, policy, unitOfWork, auditService, failureLogger, simConfig }) {
    this.bedRepo = bedRepo;
    this.refRepo = refRepo;
    this.authGuard = authGuard;
    this.policy = policy;
    this.unitOfWork = unitOfWork;
    this.auditService = auditService;
    this.failureLogger = failureLogger;
    this.simConfig = simConfig;
  }

  filterPermittedScope(session, beds) {
    return beds.filter((b) => this.policy.isWardPermitted(session, b.wardId));
  }

  markFreshness(items) {
    return items.map((b) => {
      if (this.simConfig.bedFreshnessMode === 'unknown') {
        return { ...b, updatedAtUtc: null, freshnessState: 'unknown' };
      }
      if (this.simConfig.bedFreshnessMode === 'stale') {
        return {
          ...b,
          updatedAtUtc: new Date(Date.now() - 45 * 60000).toISOString(),
          freshnessState: 'stale',
        };
      }
      return {
        ...b,
        freshnessState: b.updatedAtUtc ? 'recorded' : 'unknown',
      };
    });
  }

  assertVersion(session, expectedVersion, latest, bedId) {
    if (Number(expectedVersion) !== latest.version) {
      const msg = `Concurrent edit detected on bed ${bedId}: expected version v${expectedVersion}, current is v${latest.version} (updated by ${latest.updatedBy}). Review the latest value before resubmitting.`;
      this.failureLogger.logEvent('CONFLICT', session.userId, `Bed:${bedId}`, msg);
      throw new ConcurrencyError(msg, latest);
    }
  }

  queryBeds(session, filter = {}) {
    this.authGuard.requirePermission(session, 'bed:view');
    if (this.simConfig.failBedRetrieval) {
      this.failureLogger.logEvent('EXTERNAL_FAIL', session.userId, 'BedSource', 'Simulated bed retrieval outage');
      throw new ExternalServiceError('Bed Source', 'Unable to retrieve bed availability from operational store.');
    }

    const all = this.filterPermittedScope(session, this.bedRepo.findAll());
    const filtered = all.filter((b) => {
      if (filter.wardId && filter.wardId !== 'ALL' && b.wardId !== filter.wardId) return false;
      if (filter.category && filter.category !== 'ALL' && b.category !== filter.category) return false;
      return true;
    });

    // Apply simulation freshness override if active (without fabricating a permanent bed-list threshold)
    const items = this.markFreshness(filtered);

    return {
      items,
      availableCount: items.filter((b) => b.status === 'Ready').length,
      freshnessThresholdNote: 'Bed-list freshness threshold pending stakeholder approval (A1 AC-03 / Section 4)',
    };
  }

  getBedById(session, bedId) {
    this.authGuard.requirePermission(session, 'bed:view');
    const bed = this.bedRepo.findById(bedId);
    if (!bed) throw new ValidationError(`Bed "${bedId}" does not exist.`, 'bedId');
    this.authGuard.requirePermission(session, 'bed:view', 'ward', bed.wardId);
    return bed;
  }

  updateBedStatus(session, bedId, nextStatus, evidenceNote, expectedVersion) {
    const existing = this.bedRepo.findById(bedId);
    if (!existing) throw new ValidationError(`Bed "${bedId}" does not exist.`, 'bedId');

    this.authGuard.requirePermission(session, 'bed:update', 'ward', existing.wardId);

    if (this.simConfig.injectConcurrencyConflict) {
      this.simConfig.injectConcurrencyConflict = false;
      // Simulate another user having updated this record beforehand
      this.unitOfWork.runTransaction('concurrent-actor', `Bed:${bedId}`, (draft) => {
        const current = this.bedRepo.findById(bedId, draft);
        current.version += 1;
        current.updatedAtUtc = new Date().toISOString();
        current.updatedBy = 'usr-other-nurse';
        current.evidenceNote = `${current.evidenceNote} [Concurrent update simulated]`.trim();
        this.bedRepo.save(current, draft);
        this.auditService.recordChange(draft, 'usr-other-nurse', 'Bed', bedId, existing, current, 'Simulated concurrent edit');
      });
    }

    const latest = this.bedRepo.findById(bedId);
    this.assertVersion(session, expectedVersion, latest, bedId);

    let transition;
    try {
      transition = validateBedTransition(latest.status, nextStatus, evidenceNote);
    } catch (err) {
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, `Bed:${bedId}`, err.message);
      throw err;
    }

    if (transition.isNoOp) {
      return { updated: latest, isNoOp: true };
    }

    return this.unitOfWork.runTransaction(session.userId, `Bed:${bedId}`, (draft) => {
      const target = this.bedRepo.findById(bedId, draft);
      const before = { ...target };
      target.status = nextStatus;
      target.evidenceNote = String(evidenceNote || '').trim();
      target.version += 1;
      target.updatedAtUtc = new Date().toISOString();
      target.updatedBy = session.userId;
      this.bedRepo.save(target, draft);
      const audit = this.auditService.recordChange(draft, session.userId, 'Bed', bedId, before, target, target.evidenceNote);
      return { updated: target, audit, isNoOp: false };
    });
  }
}

export class DischargeService {
  constructor({ dischargeRepo, authGuard, policy, unitOfWork, auditService, failureLogger, simConfig }) {
    this.dischargeRepo = dischargeRepo;
    this.authGuard = authGuard;
    this.policy = policy;
    this.unitOfWork = unitOfWork;
    this.auditService = auditService;
    this.failureLogger = failureLogger;
    this.simConfig = simConfig;
  }

  filterPermittedScope(session, stays) {
    return stays.filter((s) => this.policy.isWardPermitted(session, s.wardId));
  }

  assertVersion(session, expectedVersion, latest, stayId) {
    if (Number(expectedVersion) !== latest.version) {
      const msg = `Concurrent edit detected on stay ${stayId}: expected v${expectedVersion}, current is v${latest.version}. Review latest values before resubmitting.`;
      this.failureLogger.logEvent('CONFLICT', session.userId, `HospitalStay:${stayId}`, msg);
      throw new ConcurrencyError(msg, latest);
    }
  }

  queryDischarges(session, filter = {}) {
    this.authGuard.requirePermission(session, 'discharge:view');
    if (this.simConfig.failDischargeRetrieval) {
      this.failureLogger.logEvent('EXTERNAL_FAIL', session.userId, 'DischargeSource', 'Simulated discharge retrieval outage');
      throw new ExternalServiceError('Discharge Source', 'Unable to retrieve discharge records from patient-stay service.');
    }

    const all = this.dischargeRepo.findAll();
    const permitted = this.filterPermittedScope(session, all);
    const filtered = permitted.filter((s) => {
      if (filter.wardId && filter.wardId !== 'ALL' && s.wardId !== filter.wardId) return false;
      if (filter.period && filter.period !== 'ALL') {
        const refTime = Date.parse(s.plannedAtUtc || s.actualAtUtc || s.admissionAtUtc);
        const now = Date.now();
        if (filter.period === 'next-6h') {
          if (refTime > now + 6 * 3600000 || refTime < now - 24 * 3600000) return false;
        } else if (filter.period === 'today') {
          const ictOffsetMs = 7 * 3600000;
          const nowIct = new Date(now + ictOffsetMs);
          const startOfTodayIctMs = Date.UTC(nowIct.getUTCFullYear(), nowIct.getUTCMonth(), nowIct.getUTCDate()) - ictOffsetMs;
          const endOfTodayIctMs = startOfTodayIctMs + 24 * 3600000;
          if (refTime < startOfTodayIctMs || refTime >= endOfTodayIctMs) return false;
        } else if (filter.period === 'last-24h') {
          if (refTime < now - 24 * 3600000 || refTime > now) return false;
        } else if (filter.period === 'empty-window') {
          return false;
        }
      }
      return true;
    });
    return { items: filtered };
  }

  getStayDetails(session, stayId) {
    this.authGuard.requirePermission(session, 'discharge:view');
    const stay = this.dischargeRepo.findById(stayId);
    if (!stay) throw new ValidationError(`Hospital stay "${stayId}" does not exist.`, 'stayId');
    this.authGuard.requirePermission(session, 'discharge:view', 'ward', stay.wardId);
    return stay;
  }

  updateDischarge(session, stayId, { nextStatus, plannedAtUtc, actualAtUtc, cancelReason }, expectedVersion) {
    const existing = this.dischargeRepo.findById(stayId);
    if (!existing) throw new ValidationError(`Hospital stay "${stayId}" does not exist.`, 'stayId');

    this.authGuard.requirePermission(session, 'discharge:update', 'ward', existing.wardId);

    if (this.simConfig.injectConcurrencyConflict) {
      this.simConfig.injectConcurrencyConflict = false;
      this.unitOfWork.runTransaction('concurrent-actor', `HospitalStay:${stayId}`, (draft) => {
        const current = this.dischargeRepo.findById(stayId, draft);
        current.version += 1;
        current.updatedAtUtc = new Date().toISOString();
        current.updatedBy = 'usr-other-wardlead';
        this.dischargeRepo.save(current, draft);
        this.auditService.recordChange(draft, 'usr-other-wardlead', 'HospitalStay', stayId, existing, current, 'Simulated concurrent edit');
      });
    }

    const latest = this.dischargeRepo.findById(stayId);
    this.assertVersion(session, expectedVersion, latest, stayId);

    try {
      validateDischargeTransition({
        currentStatus: latest.dischargeStatus,
        nextStatus,
        admissionAtUtc: latest.admissionAtUtc,
        plannedAtUtc,
        actualAtUtc,
        cancelReason,
      });
    } catch (err) {
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, `HospitalStay:${stayId}`, err.message);
      throw err;
    }

    return this.unitOfWork.runTransaction(session.userId, `HospitalStay:${stayId}`, (draft) => {
      const target = this.dischargeRepo.findById(stayId, draft);
      const before = { ...target };
      target.dischargeStatus = nextStatus;
      target.plannedAtUtc = plannedAtUtc || null;
      target.actualAtUtc = nextStatus === 'Discharged' ? actualAtUtc : null;
      target.cancelReason = nextStatus === 'Cancelled' ? String(cancelReason || '').trim() : '';
      target.version += 1;
      target.updatedAtUtc = new Date().toISOString();
      target.updatedBy = session.userId;
      this.dischargeRepo.save(target, draft);
      const audit = this.auditService.recordChange(draft, session.userId, 'HospitalStay', stayId, before, target, `Status -> ${nextStatus}`);
      // NOTE: Linked bed status is intentionally NOT modified (FR-15 / AC-15).
      return { updated: target, audit };
    });
  }
}

export class StaffingService {
  constructor({ staffingRepo, refRepo, authGuard, policy, unitOfWork, auditService, failureLogger, simConfig }) {
    this.staffingRepo = staffingRepo;
    this.refRepo = refRepo;
    this.authGuard = authGuard;
    this.policy = policy;
    this.unitOfWork = unitOfWork;
    this.auditService = auditService;
    this.failureLogger = failureLogger;
    this.simConfig = simConfig;
  }

  assertVersion(session, expectedVersion, latest, slotKey) {
    const currentVersion = latest ? latest.version : 0;
    if (Number(expectedVersion) !== currentVersion) {
      const msg = `Concurrent edit detected for ${slotKey}: expected v${expectedVersion}, current is v${currentVersion}. Review the latest count before resubmitting.`;
      this.failureLogger.logEvent('CONFLICT', session.userId, `Staffing:${slotKey}`, msg);
      throw new ConcurrencyError(msg, latest);
    }
  }

  queryStaffing(session, filter = {}) {
    this.authGuard.requirePermission(session, 'staffing:view');
    if (this.simConfig.failStaffingRetrieval) {
      this.failureLogger.logEvent('EXTERNAL_FAIL', session.userId, 'StaffingSource', 'Simulated staffing retrieval outage');
      throw new ExternalServiceError('Staffing Source', 'Unable to retrieve staffing records.');
    }

    const depts = this.refRepo.findByCategory(ReferenceCategory.DEPARTMENT).filter((d) => d.active && this.policy.isDepartmentPermitted(session, d.id));
    const roles = this.refRepo.findByCategory(ReferenceCategory.STAFF_ROLE).filter((r) => r.active);
    const shifts = this.refRepo.findByCategory(ReferenceCategory.SHIFT).filter((s) => s.active);

    const rows = [];
    for (const d of depts) {
      if (filter.departmentId && filter.departmentId !== 'ALL' && d.id !== filter.departmentId) continue;
      for (const s of shifts) {
        if (filter.shiftId && filter.shiftId !== 'ALL' && s.id !== filter.shiftId) continue;
        for (const r of roles) {
          if (filter.roleId && filter.roleId !== 'ALL' && r.id !== filter.roleId) continue;
          const rec = this.staffingRepo.findBySlot(d.id, r.id, s.id);
          rows.push({
            departmentId: d.id,
            departmentName: d.name,
            roleId: r.id,
            roleName: r.name,
            shiftId: s.id,
            shiftName: s.name,
            record: rec, // null means "Not recorded", never 0 (FR-19 / AC-19)
          });
        }
      }
    }
    return { rows };
  }

  updateStaffingCount(session, departmentId, roleId, shiftId, rawCount, expectedVersion) {
    this.authGuard.requirePermission(session, 'staffing:update');

    const dept = this.refRepo.findById(ReferenceCategory.DEPARTMENT, departmentId);
    const role = this.refRepo.findById(ReferenceCategory.STAFF_ROLE, roleId);
    const shift = this.refRepo.findById(ReferenceCategory.SHIFT, shiftId);

    if (!dept || !dept.active || !role || !role.active || !shift || !shift.active) {
      const msg = 'Undefined or inactive department, staff role, or shift reference.';
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, `Staffing:${departmentId}/${roleId}/${shiftId}`, msg);
      throw new ValidationError(msg, 'reference');
    }

    this.authGuard.requirePermission(session, 'staffing:update', 'department', departmentId);

    let count;
    try {
      count = validateStaffingCount(rawCount);
    } catch (err) {
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, `Staffing:${departmentId}/${roleId}/${shiftId}`, err.message);
      throw err;
    }

    if (this.simConfig.injectConcurrencyConflict) {
      this.simConfig.injectConcurrencyConflict = false;
      this.unitOfWork.runTransaction('concurrent-actor', `Staffing:${departmentId}/${roleId}/${shiftId}`, (draft) => {
        const cur = this.staffingRepo.findBySlot(departmentId, roleId, shiftId, draft);
        if (cur) {
          const prev = { ...cur };
          cur.version += 1;
          cur.availableCount = cur.availableCount + 1;
          cur.updatedAtUtc = new Date().toISOString();
          cur.updatedBy = 'usr-other-coord';
          this.staffingRepo.save(cur, draft);
          this.auditService.recordChange(draft, 'usr-other-coord', 'StaffingLevel', cur.recordId, prev, cur, 'Simulated concurrent edit');
        }
      });
    }

    const latest = this.staffingRepo.findBySlot(departmentId, roleId, shiftId);
    this.assertVersion(session, expectedVersion, latest, `${departmentId}/${roleId}/${shiftId}`);

    return this.unitOfWork.runTransaction(session.userId, `Staffing:${departmentId}/${roleId}/${shiftId}`, (draft) => {
      const target = this.staffingRepo.findBySlot(departmentId, roleId, shiftId, draft);
      const before = target ? { ...target } : null;
      const updated = target
        ? new StaffingLevel({
            ...target,
            availableCount: count,
            version: target.version + 1,
            updatedAtUtc: new Date().toISOString(),
            updatedBy: session.userId,
          })
        : new StaffingLevel({
            recordId: `STF-${departmentId}-${roleId}-${shiftId}`,
            departmentId,
            roleId,
            shiftId,
            availableCount: count,
            version: 1,
            updatedAtUtc: new Date().toISOString(),
            updatedBy: session.userId,
          });
      this.staffingRepo.save(updated, draft);
      const audit = this.auditService.recordChange(draft, session.userId, 'StaffingLevel', updated.recordId, before, updated, 'Staffing count updated');
      return { updated, audit };
    });
  }
}

export class EquipmentService {
  constructor({ equipRepo, refRepo, authGuard, unitOfWork, auditService, failureLogger, simConfig }) {
    this.equipRepo = equipRepo;
    this.refRepo = refRepo;
    this.authGuard = authGuard;
    this.unitOfWork = unitOfWork;
    this.auditService = auditService;
    this.failureLogger = failureLogger;
    this.simConfig = simConfig;
  }

  assertVersion(session, expectedVersion, latest, equipmentId) {
    if (Number(expectedVersion) !== latest.version) {
      const msg = `Concurrent edit detected on equipment ${equipmentId}: expected v${expectedVersion}, current is v${latest.version}. Review latest values before resubmitting.`;
      this.failureLogger.logEvent('CONFLICT', session.userId, `Equipment:${equipmentId}`, msg);
      throw new ConcurrencyError(msg, latest);
    }
  }

  queryEquipment(session, filter = {}) {
    this.authGuard.requirePermission(session, 'equipment:view');
    if (this.simConfig.failEquipmentRetrieval) {
      this.failureLogger.logEvent('EXTERNAL_FAIL', session.userId, 'EquipmentSource', 'Simulated equipment retrieval outage');
      throw new ExternalServiceError('Equipment Source', 'Unable to retrieve equipment inventory.');
    }
    const all = this.equipRepo.findAll();
    const filtered = all.filter((e) => {
      if (filter.typeId && filter.typeId !== 'ALL' && e.typeId !== filter.typeId) return false;
      if (filter.locationId && filter.locationId !== 'ALL' && e.locationId !== filter.locationId) return false;
      if (filter.condition && filter.condition !== 'ALL' && e.condition !== filter.condition) return false;
      return true;
    });
    return { items: filtered };
  }

  getEquipmentById(session, equipmentId) {
    this.authGuard.requirePermission(session, 'equipment:view');
    const item = this.equipRepo.findById(equipmentId);
    if (!item) throw new ValidationError(`Equipment "${equipmentId}" does not exist.`, 'equipmentId');
    return item;
  }

  updateEquipment(session, equipmentId, { locationId, condition, availability, reason }, expectedVersion) {
    this.authGuard.requirePermission(session, 'equipment:update');
    const existing = this.equipRepo.findById(equipmentId);
    if (!existing) throw new ValidationError(`Equipment "${equipmentId}" does not exist.`, 'equipmentId');

    if (this.simConfig.injectConcurrencyConflict) {
      this.simConfig.injectConcurrencyConflict = false;
      this.unitOfWork.runTransaction('concurrent-actor', `Equipment:${equipmentId}`, (draft) => {
        const cur = this.equipRepo.findById(equipmentId, draft);
        cur.version += 1;
        cur.updatedAtUtc = new Date().toISOString();
        cur.updatedBy = 'usr-other-biomed';
        this.equipRepo.save(cur, draft);
        this.auditService.recordChange(draft, 'usr-other-biomed', 'Equipment', equipmentId, existing, cur, 'Simulated concurrent edit');
      });
    }

    const latest = this.equipRepo.findById(equipmentId);
    this.assertVersion(session, expectedVersion, latest, equipmentId);

    const loc = this.refRepo.findById(ReferenceCategory.LOCATION, locationId);
    try {
      validateEquipmentUpdate({
        currentCondition: latest.condition,
        nextCondition: condition,
        nextAvailability: availability,
        locationExists: Boolean(loc && loc.active),
        locationId,
        reason,
      });
    } catch (err) {
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, `Equipment:${equipmentId}`, err.message);
      throw err;
    }

    return this.unitOfWork.runTransaction(session.userId, `Equipment:${equipmentId}`, (draft) => {
      const target = this.equipRepo.findById(equipmentId, draft);
      const before = { ...target };
      target.locationId = locationId;
      target.condition = condition;
      target.availability = availability;
      target.reason = String(reason || '').trim();
      target.version += 1;
      target.updatedAtUtc = new Date().toISOString();
      target.updatedBy = session.userId;
      this.equipRepo.save(target, draft);
      const audit = this.auditService.recordChange(draft, session.userId, 'Equipment', equipmentId, before, target, target.reason || 'Equipment updated');
      return { updated: target, audit };
    });
  }
}

export class ReferenceAdminService {
  constructor({ refRepo, bedRepo, staffingRepo, equipRepo, authGuard, unitOfWork, auditService, failureLogger }) {
    this.refRepo = refRepo;
    this.bedRepo = bedRepo;
    this.staffingRepo = staffingRepo;
    this.equipRepo = equipRepo;
    this.authGuard = authGuard;
    this.unitOfWork = unitOfWork;
    this.auditService = auditService;
    this.failureLogger = failureLogger;
  }

  listByCategory(session, category) {
    this.authGuard.requirePermission(session, 'admin:manage');
    return this.refRepo.findByCategory(category);
  }

  upsertReference(session, category, { id, name, code, mode }) {
    this.authGuard.requirePermission(session, 'admin:manage');
    const cleanId = String(id || '').trim();
    const cleanName = String(name || '').trim();
    if (!cleanId) {
      const msg = 'Reference identifier (ID) is required.';
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, `Reference:${category}`, msg);
      throw new ValidationError(msg, 'id');
    }
    if (!cleanName) {
      const msg = 'Reference name is required.';
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, `Reference:${category}/${cleanId}`, msg);
      throw new ValidationError(msg, 'name');
    }

    const existing = this.refRepo.findById(category, cleanId);
    if (mode === 'create' && existing) {
      const msg = `Duplicate identifier: "${cleanId}" already exists in ${category}.`;
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, `Reference:${category}/${cleanId}`, msg);
      throw new ValidationError(msg, 'id');
    }

    return this.unitOfWork.runTransaction(session.userId, `Reference:${category}/${cleanId}`, (draft) => {
      const before = existing ? { ...existing } : null;
      const item = new ReferenceItem({
        id: cleanId,
        category,
        name: cleanName,
        code: String(code || cleanId).trim(),
        active: existing ? existing.active : true,
        version: existing ? existing.version + 1 : 1,
        updatedAtUtc: new Date().toISOString(),
        updatedBy: session.userId,
      });
      this.refRepo.save(item, draft);
      const audit = this.auditService.recordChange(draft, session.userId, 'ReferenceItem', `${category}:${cleanId}`, before, item, mode === 'create' ? 'Reference added' : 'Reference edited');
      return { updated: item, audit };
    });
  }

  getDependencies(category, id) {
    const dependents = [];
    if (category === ReferenceCategory.WARD) {
      this.bedRepo.findAll().filter((b) => b.wardId === id).forEach((b) => dependents.push(`Bed ${b.bedId}`));
    } else if (category === ReferenceCategory.STAFF_ROLE) {
      this.staffingRepo.findAll().filter((s) => s.roleId === id).forEach((s) => dependents.push(`Staffing ${s.recordId}`));
    } else if (category === ReferenceCategory.DEPARTMENT) {
      this.staffingRepo.findAll().filter((s) => s.departmentId === id).forEach((s) => dependents.push(`Staffing ${s.recordId}`));
    } else if (category === ReferenceCategory.SHIFT) {
      this.staffingRepo.findAll().filter((s) => s.shiftId === id).forEach((s) => dependents.push(`Staffing ${s.recordId}`));
    } else if (category === ReferenceCategory.EQUIPMENT_TYPE) {
      this.equipRepo.findAll().filter((e) => e.typeId === id).forEach((e) => dependents.push(`Equipment ${e.equipmentId}`));
    } else if (category === ReferenceCategory.LOCATION) {
      this.equipRepo.findAll().filter((e) => e.locationId === id).forEach((e) => dependents.push(`Equipment ${e.equipmentId}`));
    }
    return dependents;
  }

  deactivateReference(session, category, id) {
    this.authGuard.requirePermission(session, 'admin:manage');
    const existing = this.refRepo.findById(category, id);
    if (!existing) throw new ValidationError(`Reference "${id}" not found.`, 'id');

    // Dependency check (FR-43 / AC-43)
    const dependents = this.getDependencies(category, id);

    if (dependents.length > 0) {
      const msg = `Cannot deactivate ${category} "${id}": active operational records depend on it (${dependents.join(', ')}).`;
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, `Reference:${category}/${id}`, msg);
      throw new ValidationError(msg, 'dependencies', { dependents });
    }

    return this.unitOfWork.runTransaction(session.userId, `Reference:${category}/${id}`, (draft) => {
      const target = this.refRepo.findById(category, id, draft);
      const before = { ...target };
      target.active = false;
      target.version += 1;
      target.updatedAtUtc = new Date().toISOString();
      target.updatedBy = session.userId;
      this.refRepo.save(target, draft);
      const audit = this.auditService.recordChange(draft, session.userId, 'ReferenceItem', `${category}:${id}`, before, target, 'Reference deactivated');
      return { updated: target, audit };
    });
  }
}
