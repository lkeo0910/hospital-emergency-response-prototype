/**
 * Synthetic hospital dataset for demonstration and automated testing.
 * All timestamps are stored in UTC ISO-8601 and displayed in hospital local time (UTC+07:00).
 */
import {
  Bed,
  BedStatus,
  DischargeStatus,
  Equipment,
  EquipmentAvailability,
  EquipmentCondition,
  HospitalStay,
  ReferenceCategory,
  ReferenceItem,
  RoleName,
  StaffingLevel,
  UserSession,
} from './entities.js';

export const DEMO_PERSONAS = [
  new UserSession({
    userId: 'usr-staff-01',
    displayName: 'Nurse Minh (Hospital Staff)',
    role: RoleName.HOSPITAL_STAFF,
    wardScope: ['W-ED', 'W-ICU', 'W-GEN', 'W-SURG'],
    departmentScope: ['D-ED', 'D-ICU', 'D-GEN'],
    restrictedMetrics: [],
    restrictedFilters: [],
    restrictedLayouts: [],
    canCustomiseReports: true,
  }),
  new UserSession({
    userId: 'usr-ward-ed-icu',
    displayName: 'Andy Ward Lead (Authorised Ward Staff: ED & ICU)',
    role: RoleName.WARD_STAFF,
    wardScope: ['W-ED', 'W-ICU'],
    departmentScope: ['D-ED', 'D-ICU'],
    restrictedMetrics: [],
    restrictedFilters: [],
    restrictedLayouts: [],
    canCustomiseReports: true,
  }),
  new UserSession({
    userId: 'usr-coord-staff',
    displayName: 'Khoi Shift Lead (Staffing Coordinator)',
    role: RoleName.STAFFING_COORDINATOR,
    wardScope: ['W-ED', 'W-ICU', 'W-GEN', 'W-SURG'],
    departmentScope: ['D-ED', 'D-ICU', 'D-GEN'],
    restrictedMetrics: [],
    restrictedFilters: [],
    restrictedLayouts: [],
    canCustomiseReports: true,
  }),
  new UserSession({
    userId: 'usr-coord-equip',
    displayName: 'Khoi Asset Lead (Equipment Coordinator)',
    role: RoleName.EQUIPMENT_COORDINATOR,
    wardScope: ['W-ED', 'W-ICU', 'W-GEN', 'W-SURG'],
    departmentScope: ['D-ED', 'D-ICU', 'D-GEN'],
    restrictedMetrics: [],
    restrictedFilters: [],
    restrictedLayouts: [],
    canCustomiseReports: true,
  }),
  new UserSession({
    userId: 'usr-admin-01',
    displayName: 'Kiet SysAdmin (Hospital Administrator)',
    role: RoleName.HOSPITAL_ADMIN,
    wardScope: ['W-ED', 'W-ICU', 'W-GEN', 'W-SURG'],
    departmentScope: ['D-ED', 'D-ICU', 'D-GEN'],
    restrictedMetrics: [],
    restrictedFilters: [],
    restrictedLayouts: [],
    canCustomiseReports: true,
  }),
  new UserSession({
    userId: 'usr-rep-restricted',
    displayName: 'Restricted Analyst (Limited Reporting Role)',
    role: RoleName.RESTRICTED_REPORTER,
    wardScope: ['W-ED', 'W-ICU'],
    departmentScope: ['D-ED', 'D-ICU'],
    restrictedMetrics: ['dischargeDelayMinutes'],
    restrictedFilters: ['D-GEN'],
    restrictedLayouts: ['executive-dense'],
    canCustomiseReports: true,
  }),
];

export function createInitialSeed() {
  const nowMs = Date.now();
  const minsAgo = (m) => new Date(nowMs - m * 60000).toISOString();

  const references = [
    new ReferenceItem({ id: 'W-ED', category: ReferenceCategory.WARD, name: 'Emergency Department', code: 'W-ED', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'W-ICU', category: ReferenceCategory.WARD, name: 'Intensive Care Unit', code: 'W-ICU', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'W-GEN', category: ReferenceCategory.WARD, name: 'General Medical Ward', code: 'W-GEN', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'W-SURG', category: ReferenceCategory.WARD, name: 'Surgical Isolation Ward', code: 'W-SURG', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),

    new ReferenceItem({ id: 'D-ED', category: ReferenceCategory.DEPARTMENT, name: 'Emergency Dept', code: 'D-ED', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'D-ICU', category: ReferenceCategory.DEPARTMENT, name: 'Critical Care', code: 'D-ICU', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'D-GEN', category: ReferenceCategory.DEPARTMENT, name: 'General Medicine', code: 'D-GEN', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),

    new ReferenceItem({ id: 'ROLE-RN', category: ReferenceCategory.STAFF_ROLE, name: 'Registered Nurse', code: 'RN', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'ROLE-MD', category: ReferenceCategory.STAFF_ROLE, name: 'Emergency Physician', code: 'MD', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'ROLE-RT', category: ReferenceCategory.STAFF_ROLE, name: 'Respiratory Therapist', code: 'RT', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),

    new ReferenceItem({ id: 'SH-AM', category: ReferenceCategory.SHIFT, name: 'Morning (07:00-15:00)', code: 'AM', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'SH-PM', category: ReferenceCategory.SHIFT, name: 'Afternoon (15:00-23:00)', code: 'PM', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'SH-NT', category: ReferenceCategory.SHIFT, name: 'Night (23:00-07:00)', code: 'NT', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),

    new ReferenceItem({ id: 'EQT-VENT', category: ReferenceCategory.EQUIPMENT_TYPE, name: 'Mechanical Ventilator', code: 'VENT', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'EQT-MON', category: ReferenceCategory.EQUIPMENT_TYPE, name: 'Cardiac Monitor', code: 'MON', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'EQT-DEFIB', category: ReferenceCategory.EQUIPMENT_TYPE, name: 'Defibrillator', code: 'DEFIB', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),

    new ReferenceItem({ id: 'LOC-ED-BAY1', category: ReferenceCategory.LOCATION, name: 'ED Resus Bay 1', code: 'LOC-ED-1', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'LOC-ICU-A', category: ReferenceCategory.LOCATION, name: 'ICU Pod A', code: 'LOC-ICU-A', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
    new ReferenceItem({ id: 'LOC-BIOMED', category: ReferenceCategory.LOCATION, name: 'Biomed Workshop', code: 'LOC-BIO', active: true, version: 1, updatedAtUtc: minsAgo(120), updatedBy: 'usr-admin-01' }),
  ];

  const beds = [
    new Bed({ bedId: 'B-101', wardId: 'W-ICU', category: 'ICU', status: BedStatus.READY, version: 1, updatedAtUtc: minsAgo(2), updatedBy: 'usr-ward-ed-icu', evidenceNote: 'Sanitised and verified' }),
    new Bed({ bedId: 'B-102', wardId: 'W-ICU', category: 'ICU', status: BedStatus.OCCUPIED, version: 2, updatedAtUtc: minsAgo(5), updatedBy: 'usr-ward-ed-icu', evidenceNote: 'Linked stay ST-2001' }),
    new Bed({ bedId: 'B-201', wardId: 'W-ED', category: 'Trauma', status: BedStatus.READY, version: 1, updatedAtUtc: minsAgo(1), updatedBy: 'usr-ward-ed-icu', evidenceNote: 'Ready for triage' }),
    new Bed({ bedId: 'B-202', wardId: 'W-ED', category: 'Observation', status: BedStatus.CLEANING, version: 1, updatedAtUtc: minsAgo(4), updatedBy: 'usr-ward-ed-icu', evidenceNote: 'Patient departed ST-2002' }),
    new Bed({ bedId: 'B-203', wardId: 'W-ED', category: 'Trauma', status: BedStatus.OUT_OF_SERVICE, version: 1, updatedAtUtc: minsAgo(40), updatedBy: 'usr-ward-ed-icu', evidenceNote: 'Oxygen wall port repair' }),
    new Bed({ bedId: 'B-301', wardId: 'W-GEN', category: 'General', status: BedStatus.OCCUPIED, version: 1, updatedAtUtc: minsAgo(10), updatedBy: 'usr-admin-01', evidenceNote: 'Linked stay ST-2003' }),
    new Bed({ bedId: 'B-401', wardId: 'W-SURG', category: 'Isolation', status: BedStatus.READY, version: 1, updatedAtUtc: null, updatedBy: 'system-seed', evidenceNote: 'Initial seed without timestamp' }),
  ];

  const stays = [
    new HospitalStay({
      stayId: 'ST-2001',
      wardId: 'W-ICU',
      bedId: 'B-102',
      admissionAtUtc: minsAgo(600),
      dischargeStatus: DischargeStatus.PLANNED,
      plannedAtUtc: minsAgo(-60),
      actualAtUtc: null,
      version: 1,
      updatedAtUtc: minsAgo(15),
      updatedBy: 'usr-ward-ed-icu',
    }),
    new HospitalStay({
      stayId: 'ST-2002',
      wardId: 'W-ED',
      bedId: 'B-202',
      admissionAtUtc: minsAgo(420),
      dischargeStatus: DischargeStatus.IN_PROGRESS,
      plannedAtUtc: minsAgo(30), // Overdue planned time - valid per A1 3.2.5
      actualAtUtc: null,
      version: 1,
      updatedAtUtc: minsAgo(8),
      updatedBy: 'usr-ward-ed-icu',
    }),
    new HospitalStay({
      stayId: 'ST-2003',
      wardId: 'W-GEN',
      bedId: 'B-301',
      admissionAtUtc: minsAgo(900),
      dischargeStatus: DischargeStatus.IN_PROGRESS,
      plannedAtUtc: minsAgo(120),
      actualAtUtc: null,
      version: 1,
      updatedAtUtc: minsAgo(25),
      updatedBy: 'usr-admin-01',
    }),
    new HospitalStay({
      stayId: 'ST-2004',
      wardId: 'W-SURG',
      bedId: 'B-401',
      admissionAtUtc: minsAgo(1440),
      dischargeStatus: DischargeStatus.DISCHARGED,
      plannedAtUtc: minsAgo(300),
      actualAtUtc: minsAgo(280),
      version: 2,
      updatedAtUtc: minsAgo(280),
      updatedBy: 'usr-admin-01',
    }),
  ];

  const staffing = [
    new StaffingLevel({ recordId: 'STF-ED-RN-AM', departmentId: 'D-ED', roleId: 'ROLE-RN', shiftId: 'SH-AM', availableCount: 12, version: 1, updatedAtUtc: minsAgo(10), updatedBy: 'usr-coord-staff' }),
    new StaffingLevel({ recordId: 'STF-ED-MD-AM', departmentId: 'D-ED', roleId: 'ROLE-MD', shiftId: 'SH-AM', availableCount: 4, version: 1, updatedAtUtc: minsAgo(10), updatedBy: 'usr-coord-staff' }),
    new StaffingLevel({ recordId: 'STF-ICU-RN-AM', departmentId: 'D-ICU', roleId: 'ROLE-RN', shiftId: 'SH-AM', availableCount: 9, version: 1, updatedAtUtc: minsAgo(6), updatedBy: 'usr-coord-staff' }),
    new StaffingLevel({ recordId: 'STF-ICU-RT-AM', departmentId: 'D-ICU', roleId: 'ROLE-RT', shiftId: 'SH-AM', availableCount: 3, version: 1, updatedAtUtc: minsAgo(6), updatedBy: 'usr-coord-staff' }),
    // Intentionally leave D-ED + ROLE-RT + SH-AM and Night shifts unrecorded to demonstrate "Not recorded" vs 0!
    new StaffingLevel({ recordId: 'STF-GEN-RN-AM', departmentId: 'D-GEN', roleId: 'ROLE-RN', shiftId: 'SH-AM', availableCount: 7, version: 1, updatedAtUtc: minsAgo(18), updatedBy: 'usr-coord-staff' }),
  ];

  const equipment = [
    new Equipment({ equipmentId: 'EQ-V01', typeId: 'EQT-VENT', locationId: 'LOC-ICU-A', condition: EquipmentCondition.OPERATIONAL, availability: EquipmentAvailability.AVAILABLE, reason: 'Ready for ICU intake', version: 1, updatedAtUtc: minsAgo(3), updatedBy: 'usr-coord-equip' }),
    new Equipment({ equipmentId: 'EQ-V02', typeId: 'EQT-VENT', locationId: 'LOC-BIOMED', condition: EquipmentCondition.UNDER_MAINTENANCE, availability: EquipmentAvailability.UNAVAILABLE, reason: 'Annual calibration', version: 1, updatedAtUtc: minsAgo(55), updatedBy: 'usr-coord-equip' }),
    new Equipment({ equipmentId: 'EQ-M01', typeId: 'EQT-MON', locationId: 'LOC-ED-BAY1', condition: EquipmentCondition.OPERATIONAL, availability: EquipmentAvailability.IN_USE, reason: 'Assigned to Trauma Bay 1', version: 1, updatedAtUtc: minsAgo(12), updatedBy: 'usr-coord-equip' }),
    new Equipment({ equipmentId: 'EQ-D01', typeId: 'EQT-DEFIB', locationId: 'LOC-ED-BAY1', condition: EquipmentCondition.OUT_OF_SERVICE, availability: EquipmentAvailability.UNAVAILABLE, reason: 'Battery module replacement pending', version: 1, updatedAtUtc: minsAgo(90), updatedBy: 'usr-coord-equip' }),
    new Equipment({ equipmentId: 'EQ-M02', typeId: 'EQT-MON', locationId: 'LOC-ICU-A', condition: EquipmentCondition.UNKNOWN, availability: EquipmentAvailability.UNAVAILABLE, reason: 'Awaiting initial condition check', version: 1, updatedAtUtc: null, updatedBy: 'system-seed' }),
  ];

  const fieldOwnershipRules = [
    { fieldPath: 'Bed.id', authoritativeOwner: 'BedManagement', version: 1 },
    { fieldPath: 'Bed.status', authoritativeOwner: 'WardStaffLocal', version: 1 },
    { fieldPath: 'Discharge.stayID', authoritativeOwner: 'PatientStayADT', version: 1 },
    { fieldPath: 'Discharge.status', authoritativeOwner: 'PatientStayADT', version: 1 },
    { fieldPath: 'Staffing.availableCount', authoritativeOwner: 'StaffingCoordinatorLocal', version: 1 },
    { fieldPath: 'Equipment.status', authoritativeOwner: 'EquipmentCoordinatorLocal', version: 1 },
  ];

  const syncConnections = [
    { connectionId: 'CONN-HOSP-CORE', name: 'Hospital ADT, Bed & Asset Gateway', sourceSystem: 'HOSP-ADT-01', enabled: true },
  ];

  return {
    references,
    beds,
    stays,
    staffing,
    equipment,
    fieldOwnershipRules,
    syncConnections,
    savedViews: {},
    audits: [],
    failureLogs: [],
    appliedEventKeys: [],
    rejectedEvents: [],
    syncSummaries: [],
    syncConflicts: [],
    lastSyncSuccessUtc: minsAgo(35),
  };
}
