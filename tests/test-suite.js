/**
 * Automated verification suite exercising A1 test scenarios (TC-01 through TC-48c),
 * RBAC positive/negative enforcement (NFR-04), audit separation (NFR-06), and concurrency/idempotency (NFR-11).
 */
import { createHospitalApp } from '../js/main.js';
import {
  AuthorisationError,
  BedStatus,
  ConcurrencyError,
  DischargeStatus,
  EquipmentAvailability,
  EquipmentCondition,
  ExternalServiceError,
  PersistenceError,
  ReferenceCategory,
  ValidationError,
} from '../js/model/entities.js';

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

function assertThrows(fn, ErrorType, msg) {
  let caught = null;
  try {
    fn();
  } catch (e) {
    caught = e;
  }
  if (!caught) throw new Error(`Expected ${ErrorType.name} to be thrown: ${msg}`);
  if (!(caught instanceof ErrorType)) {
    throw new Error(`Expected ${ErrorType.name} but got ${caught.constructor.name}: ${caught.message} (${msg})`);
  }
  return caught;
}

export function runAllTests() {
  const results = [];
  function test(id, desc, fn) {
    try {
      fn();
      results.push({ id, desc, status: 'PASS', detail: 'OK' });
    } catch (err) {
      results.push({ id, desc, status: 'FAIL', detail: err.message });
    }
  }

  // F01: UC-01 & UC-02
  test('TC-01/02', 'Filter permitted beds and verify only Ready counts as available', () => {
    const app = createHospitalApp('usr-ward-ed-icu'); // scope: W-ED, W-ICU
    const res = app.services.bedService.queryBeds(app.getSession(), { wardId: 'ALL', category: 'ALL' });
    assert(res.items.every((b) => ['W-ED', 'W-ICU'].includes(b.wardId)), 'Only permitted wards returned');
    assert(res.availableCount === 2, `Expected 2 Ready beds in ED+ICU, got ${res.availableCount}`);
  });

  test('TC-03a/03b', 'Display stale indicator when simulated and unknown freshness when update time missing', () => {
    const app = createHospitalApp('usr-staff-01');
    const normal = app.services.bedService.queryBeds(app.getSession(), {});
    const b401 = normal.items.find((b) => b.bedId === 'B-401');
    assert(b401.freshnessState === 'unknown', 'B-401 should have unknown freshness');
    app.simConfig.bedFreshnessMode = 'stale';
    const stale = app.services.bedService.queryBeds(app.getSession(), {});
    assert(stale.items.every((b) => b.freshnessState === 'stale'), 'Stale mode marks beds stale');
  });

  test('TC-04a/04b', 'No-matching beds returns empty list; retrieval outage throws ExternalServiceError', () => {
    const app = createHospitalApp('usr-staff-01');
    const empty = app.services.bedService.queryBeds(app.getSession(), { wardId: 'W-ICU', category: 'Trauma' });
    assert(empty.items.length === 0, 'Empty list on unmatched filter');
    app.simConfig.failBedRetrieval = true;
    assertThrows(() => app.services.bedService.queryBeds(app.getSession(), {}), ExternalServiceError, 'Bed outage');
  });

  test('TC-06a/b/d', 'Reject blank status, Occupied->Ready directly, and unsupported RESERVED status', () => {
    const app = createHospitalApp('usr-ward-ed-icu');
    assertThrows(() => app.services.bedService.updateBedStatus(app.getSession(), 'B-102', '', 'note', 2), ValidationError, 'Blank status');
    assertThrows(() => app.services.bedService.updateBedStatus(app.getSession(), 'B-102', BedStatus.READY, 'note', 2), ValidationError, 'Occupied->Ready');
    assertThrows(() => app.services.bedService.updateBedStatus(app.getSession(), 'B-102', 'RESERVED', 'note', 2), ValidationError, 'RESERVED');
    assert(app.store.beds.find((b) => b.bedId === 'B-102').status === BedStatus.OCCUPIED, 'Prior status preserved');
  });

  test('TC-06c', 'Reject outdated bed version and return latest record for review', () => {
    const app = createHospitalApp('usr-ward-ed-icu');
    app.simConfig.injectConcurrencyConflict = true;
    const err = assertThrows(
      () => app.services.bedService.updateBedStatus(app.getSession(), 'B-102', BedStatus.CLEANING, 'Patient departed', 2),
      ConcurrencyError,
      'Outdated version'
    );
    assert(err.latestRecord.version === 3, 'Latest version returned in conflict error');
  });

  test('TC-07/08', 'Valid bed update commits atomically; persistence failure rolls back status and audit', () => {
    const app = createHospitalApp('usr-ward-ed-icu');
    const ok = app.services.bedService.updateBedStatus(app.getSession(), 'B-102', BedStatus.CLEANING, 'Patient departed', 2);
    assert(ok.updated.status === BedStatus.CLEANING && ok.updated.version === 3, 'Bed moved to Cleaning');
    const auditsBefore = app.store.audits.length;
    app.simConfig.failNextPersistence = true;
    assertThrows(
      () => app.services.bedService.updateBedStatus(app.getSession(), 'B-102', BedStatus.READY, 'Sanitised', 3),
      PersistenceError,
      'Persistence fail'
    );
    assert(app.store.beds.find((b) => b.bedId === 'B-102').status === BedStatus.CLEANING, 'Rolled back to Cleaning');
    assert(app.store.audits.length === auditsBefore, 'Audit count unchanged after rollback');
  });

  // F02: UC-03 & UC-04
  test('TC-09-12', 'Filter discharges by permitted scope, deny out-of-scope details, handle outage', () => {
    const app = createHospitalApp('usr-ward-ed-icu'); // cannot view W-GEN/W-SURG
    const list = app.services.dischargeService.queryDischarges(app.getSession(), {});
    assert(list.items.every((s) => ['W-ED', 'W-ICU'].includes(s.wardId)), 'Only ED/ICU discharges visible');
    assertThrows(() => app.services.dischargeService.getStayDetails(app.getSession(), 'ST-2003'), AuthorisationError, 'Deny W-GEN stay details');
    app.simConfig.failDischargeRetrieval = true;
    assertThrows(() => app.services.dischargeService.queryDischarges(app.getSession(), {}), ExternalServiceError, 'Discharge outage');
  });

  test('TC-14a-e/15/16', 'Discharge validation rules, Discharged does not mark bed Ready, save failure preserves', () => {
    const app = createHospitalApp('usr-ward-ed-icu');
    const pastIso = new Date(Date.now() - 100000000).toISOString();
    const futureIso = new Date(Date.now() + 3600000).toISOString();
    const validActual = new Date(Date.now() - 60000).toISOString();

    assertThrows(() => app.services.dischargeService.updateDischarge(app.getSession(), 'ST-2002', { nextStatus: DischargeStatus.DISCHARGED, actualAtUtc: null }, 1), ValidationError, 'Missing actualAt');
    assertThrows(() => app.services.dischargeService.updateDischarge(app.getSession(), 'ST-2002', { nextStatus: DischargeStatus.DISCHARGED, actualAtUtc: pastIso }, 1), ValidationError, 'actualAt before admissionAt');
    assertThrows(() => app.services.dischargeService.updateDischarge(app.getSession(), 'ST-2002', { nextStatus: DischargeStatus.DISCHARGED, actualAtUtc: futureIso }, 1), ValidationError, 'actualAt in future');
    assertThrows(() => app.services.dischargeService.updateDischarge(app.getSession(), 'ST-2002', { nextStatus: DischargeStatus.PLANNED }, 1), ValidationError, 'In progress -> Planned');

    // Valid completion: linked bed B-202 is Cleaning and must stay Cleaning!
    const ok = app.services.dischargeService.updateDischarge(app.getSession(), 'ST-2002', { nextStatus: DischargeStatus.DISCHARGED, actualAtUtc: validActual }, 1);
    assert(ok.updated.dischargeStatus === DischargeStatus.DISCHARGED, 'Stay marked Discharged');
    assert(app.store.beds.find((b) => b.bedId === 'B-202').status === BedStatus.CLEANING, 'Linked bed NOT automatically marked Ready');

    // Terminal reopening blocked
    assertThrows(() => app.services.dischargeService.updateDischarge(app.getSession(), 'ST-2002', { nextStatus: DischargeStatus.PLANNED }, 2), ValidationError, 'Discharged -> Planned');
  });

  // F03: UC-05 & UC-06
  test('TC-17-24', 'Missing staffing shows null (Not recorded), rejects -1 / 1.5 / unknown ref, commits valid integer', () => {
    const app = createHospitalApp('usr-coord-staff');
    const list = app.services.staffingService.queryStaffing(app.getSession(), { departmentId: 'D-ED', shiftId: 'SH-NT' });
    assert(list.rows.length > 0 && list.rows.every((r) => r.record === null), 'Unrecorded night shift returns null, not 0');

    assertThrows(() => app.services.staffingService.updateStaffingCount(app.getSession(), 'D-ED', 'ROLE-RN', 'SH-AM', '-1', 1), ValidationError, 'Negative count');
    assertThrows(() => app.services.staffingService.updateStaffingCount(app.getSession(), 'D-ED', 'ROLE-RN', 'SH-AM', '1.5', 1), ValidationError, 'Fractional count');
    assertThrows(() => app.services.staffingService.updateStaffingCount(app.getSession(), 'D-NONE', 'ROLE-RN', 'SH-AM', '5', 0), ValidationError, 'Unknown dept');

    const ok = app.services.staffingService.updateStaffingCount(app.getSession(), 'D-ED', 'ROLE-RN', 'SH-NT', '6', 0);
    assert(ok.updated.availableCount === 6 && ok.updated.version === 1, 'New staffing slot recorded');
  });

  // F04: UC-07 & UC-08
  test('TC-25-32', 'Equipment displays Unknown condition, blocks Out of service -> Operational & Under maintenance + Available', () => {
    const app = createHospitalApp('usr-coord-equip');
    const eqM02 = app.services.equipmentService.getEquipmentById(app.getSession(), 'EQ-M02');
    assert(eqM02.condition === EquipmentCondition.UNKNOWN, 'Unknown condition preserved');

    assertThrows(() => app.services.equipmentService.updateEquipment(app.getSession(), 'EQ-D01', { locationId: 'LOC-UNKNOWN', condition: EquipmentCondition.UNDER_MAINTENANCE, availability: EquipmentAvailability.UNAVAILABLE, reason: 'Repair' }, 1), ValidationError, 'Unknown location');
    assertThrows(() => app.services.equipmentService.updateEquipment(app.getSession(), 'EQ-D01', { locationId: 'LOC-BIOMED', condition: EquipmentCondition.UNKNOWN, availability: EquipmentAvailability.UNAVAILABLE, reason: 'x' }, 1), ValidationError, 'Reject UNKNOWN as update');
    assertThrows(() => app.services.equipmentService.updateEquipment(app.getSession(), 'EQ-D01', { locationId: 'LOC-BIOMED', condition: EquipmentCondition.OPERATIONAL, availability: EquipmentAvailability.AVAILABLE, reason: 'Attempt bypass' }, 1), ValidationError, 'Out of service -> Operational blocked');
    assertThrows(() => app.services.equipmentService.updateEquipment(app.getSession(), 'EQ-V02', { locationId: 'LOC-BIOMED', condition: EquipmentCondition.UNDER_MAINTENANCE, availability: EquipmentAvailability.AVAILABLE, reason: 'Invalid combo' }, 1), ValidationError, 'Under maintenance + Available blocked');

    const ok = app.services.equipmentService.updateEquipment(app.getSession(), 'EQ-V02', { locationId: 'LOC-ICU-A', condition: EquipmentCondition.OPERATIONAL, availability: EquipmentAvailability.AVAILABLE, reason: 'Signed biomed clearance #44' }, 1);
    assert(ok.updated.condition === EquipmentCondition.OPERATIONAL && ok.updated.availability === EquipmentAvailability.AVAILABLE, 'Equipment restored with clearance');
  });

  // F05: UC-09 & UC-10
  test('TC-33-40', 'Dashboard freshness (>60s stale), Power BI outage, restricted customisation, personal saved views', () => {
    const app = createHospitalApp('usr-rep-restricted');
    const dash = app.services.reportingService.getOperationalDashboard(app.getSession(), {});
    assert(!dash.visuals.some((v) => v.id === 'dischargeDelayMinutes'), 'Restricted metric omitted');

    app.simConfig.delayDashboardData = true;
    const staleDash = app.services.reportingService.getOperationalDashboard(app.getSession(), {});
    assert(staleDash.isStale === true, 'Dashboard >60s marked stale');
    app.simConfig.delayDashboardData = false;

    app.simConfig.failPowerBI = true;
    assertThrows(() => app.services.reportingService.getOperationalDashboard(app.getSession(), {}), ExternalServiceError, 'Power BI outage');
    app.simConfig.failPowerBI = false;

    assertThrows(() => app.services.reportingService.previewCustomReport(app.getSession(), {
      metrics: ['dischargeDelayMinutes'], departmentIds: ['D-ED'], layout: 'grid', period: '24h',
    }), ValidationError, 'Restricted metric rejected in preview');

    const saved = app.services.reportingService.savePersonalView(app.getSession(), {
      metrics: ['readyBeds', 'staffingTotal'], departmentIds: ['D-ED'], layout: 'grid', period: '24h',
    }, 'ED Shift View');
    assert(saved.savedView.version === 1, 'Personal view saved');
    const reopened = app.services.reportingService.getCustomiseOptions(app.getSession());
    assert(reopened.savedView.name === 'ED Shift View', 'Owner restores saved view');
  });

  // F06: UC-11 & UC-12
  test('TC-41-44', 'Reference CRUD rejects missing ID, duplicate ID, and active ward dependency (W-ICU -> B-101)', () => {
    const app = createHospitalApp('usr-admin-01');
    assertThrows(() => app.services.refAdminService.upsertReference(app.getSession(), ReferenceCategory.WARD, { id: '', name: 'Test', mode: 'create' }), ValidationError, 'Missing ID');
    assertThrows(() => app.services.refAdminService.upsertReference(app.getSession(), ReferenceCategory.WARD, { id: 'W-ICU', name: 'Dup', mode: 'create' }), ValidationError, 'Duplicate ID');
    const depErr = assertThrows(() => app.services.refAdminService.deactivateReference(app.getSession(), ReferenceCategory.WARD, 'W-ICU'), ValidationError, 'Active bed dependency');
    assert(depErr.message.includes('B-101'), 'Dependency error identifies B-101');

    const added = app.services.refAdminService.upsertReference(app.getSession(), ReferenceCategory.WARD, { id: 'W-OBS', name: 'Observation Annex', mode: 'create' });
    assert(added.updated.id === 'W-OBS', 'New unused ward created');
    const deact = app.services.refAdminService.deactivateReference(app.getSession(), ReferenceCategory.WARD, 'W-OBS');
    assert(deact.updated.active === false, 'Unused ward deactivated cleanly');
  });

  test('TC-45-48', 'UC-12 sync auth-first, mixed outcome reconciliation, idempotent retry, and failure preserves lastSuccessUtc', () => {
    const app = createHospitalApp('usr-admin-01');
    const prevSuccess = app.store.lastSyncSuccessUtc;

    // 1. Auth fail -> preserves lastSuccessUtc, zero accepted
    app.simConfig.syncScenario = 'auth-fail';
    const authRes = app.services.syncService.executeSync(app.getSession(), 'CONN-HOSP-CORE');
    assert(authRes.error && app.store.lastSyncSuccessUtc === prevSuccess, 'Auth fail preserves last-success time');

    // 2. Commit fail -> preserves local data & lastSuccessUtc
    app.simConfig.syncScenario = 'commit-fail';
    const commitRes = app.services.syncService.executeSync(app.getSession(), 'CONN-HOSP-CORE');
    assert(commitRes.error && app.store.lastSyncSuccessUtc === prevSuccess, 'Commit fail preserves last-success time');
    assert(app.store.stays.find((s) => s.stayId === 'ST-2001').dischargeStatus === DischargeStatus.PLANNED, 'ST-2001 rolled back to Planned');

    // 3. Mixed valid/conflict/rejected/duplicate batch
    app.simConfig.syncScenario = 'mixed';
    const okRes = app.services.syncService.executeSync(app.getSession(), 'CONN-HOSP-CORE');
    assert(okRes.summary.acceptedCount === 1, `Expected 1 accepted, got ${okRes.summary.acceptedCount}`);
    assert(okRes.summary.duplicateCount === 1, `Expected 1 duplicate skipped, got ${okRes.summary.duplicateCount}`);
    assert(okRes.summary.rejectedCount === 1, `Expected 1 rejected, got ${okRes.summary.rejectedCount}`);
    assert(okRes.summary.conflictCount === 1, `Expected 1 conflict, got ${okRes.summary.conflictCount}`);
    assert(okRes.summary.lastSuccessUpdated === true, 'Last success updated on commit');
    assert(app.store.stays.find((s) => s.stayId === 'ST-2001').dischargeStatus === DischargeStatus.IN_PROGRESS, 'ST-2001 updated by authoritative sync');
    assert(app.store.beds.find((b) => b.bedId === 'B-101').status === BedStatus.READY, 'Non-authoritative bed update quarantined, local Ready kept');

    // 4. Retry same batch -> previously accepted event is skipped idempotently
    const retryRes = app.services.syncService.executeSync(app.getSession(), 'CONN-HOSP-CORE');
    assert(retryRes.summary.acceptedCount === 0 && retryRes.summary.duplicateCount === 2, 'Retry skips previously applied event');
  });

  test('NFR-04', 'Authorisation denies write attempts from read-only Hospital Staff and logs to FailureLog (not Audit)', () => {
    const app = createHospitalApp('usr-staff-01');
    const auditsBefore = app.store.audits.length;
    const failsBefore = app.store.failureLogs.length;
    assertThrows(() => app.services.bedService.updateBedStatus(app.getSession(), 'B-101', BedStatus.OCCUPIED, 'test', 1), AuthorisationError, 'Staff cannot update bed');
    assertThrows(() => app.services.refAdminService.listByCategory(app.getSession(), ReferenceCategory.WARD), AuthorisationError, 'Staff cannot access admin');
    assertThrows(() => app.services.syncService.executeSync(app.getSession(), 'CONN-HOSP-CORE'), AuthorisationError, 'Staff cannot run sync');
    assert(app.store.audits.length === auditsBefore, 'Denied attempts do not pollute committed Audit trail');
    assert(app.store.failureLogs.length === failsBefore + 3, 'Denied attempts recorded in separate FailureLog');
  });

  return results;
}
