/**
 * Adapter Pattern: IHospitalSystemClient isolating external hospital integration protocols.
 * Normalises incoming source records into canonical SyncEvent objects with UTC timestamps.
 */
import { ExternalServiceError, SyncEvent } from '../model/entities.js';

export class HospitalSyncAdapter {
  constructor(simConfig) {
    this.simConfig = simConfig;
    this.providerLabel = 'Simulated Hospital ADT/Asset Gateway Adapter';
  }

  /**
   * Step 1 of UC-12: Connection authentication BEFORE requesting operational records.
   */
  authenticate(connection) {
    if (!connection || !connection.enabled) {
      throw new ExternalServiceError(connection?.name || 'Hospital System', 'Connection is disabled or unconfigured.', 'SYNC_AUTH_FAILED');
    }
    if (this.simConfig.syncScenario === 'auth-fail') {
      throw new ExternalServiceError(connection.name, 'Authentication failed: invalid gateway token or client certificate (simulated).', 'SYNC_AUTH_FAILED');
    }
    return { token: `tok-${connection.connectionId}-${Date.now()}`, authenticatedAtUtc: new Date().toISOString() };
  }

  /**
   * Step 2 of UC-12: Requests operational events only after receiving a valid auth token.
   */
  fetchOperationalEvents(connection, authToken) {
    if (!authToken || !authToken.token) {
      throw new ExternalServiceError(connection.name, 'Unauthenticated operational record request blocked.', 'SYNC_AUTH_FAILED');
    }
    if (this.simConfig.syncScenario === 'retrieval-interrupted') {
      throw new ExternalServiceError(connection.name, 'Retrieval interrupted mid-stream before validation completed (simulated).', 'SYNC_RETRIEVAL_INTERRUPTED');
    }

    const nowIso = new Date().toISOString();
    const olderIso = new Date(Date.now() - 3600000).toISOString();

    return [
      // 1. Valid authoritative ADT discharge update (PatientStayADT owns Discharge.status)
      new SyncEvent({
        sourceSystem: 'HOSP-ADT-01',
        externalId: 'ST-2001',
        changeId: 'CHG-9001',
        sourceUpdatedAtUtc: nowIso,
        targetType: 'Discharge',
        payload: { stayId: 'ST-2001', dischargeState: 'IN_PROGRESS', plannedAt: nowIso },
      }),
      // 2. Non-authoritative / conflicting Bed update (WardStaffLocal owns Bed.status in this site policy, and B-101 is newer locally)
      new SyncEvent({
        sourceSystem: 'HOSP-BED-01',
        externalId: 'B-101',
        changeId: 'CHG-9002',
        sourceUpdatedAtUtc: olderIso,
        targetType: 'Bed',
        payload: { bedId: 'B-101', wardId: 'W-ICU', bedState: 'OCCUPIED' },
      }),
      // 3. Invalid event (unparseable timestamp & unknown status code)
      new SyncEvent({
        sourceSystem: 'HOSP-BED-01',
        externalId: 'B-201',
        changeId: 'CHG-9003',
        sourceUpdatedAtUtc: 'NOT-A-VALID-TIMESTAMP',
        targetType: 'Bed',
        payload: { bedId: 'B-201', wardId: 'W-ED', bedState: 'RESERVED' },
      }),
      // 4. Replayed / duplicate event on retry (same sourceSystem + externalId + changeId)
      new SyncEvent({
        sourceSystem: 'HOSP-ADT-01',
        externalId: 'ST-2001',
        changeId: 'CHG-9001',
        sourceUpdatedAtUtc: nowIso,
        targetType: 'Discharge',
        payload: { stayId: 'ST-2001', dischargeState: 'IN_PROGRESS', plannedAt: nowIso },
      }),
    ];
  }
}
