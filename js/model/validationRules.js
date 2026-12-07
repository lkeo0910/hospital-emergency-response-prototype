/**
 * Validation rules implementing A1 Sections 3.1.5, 3.2.5, 3.3.4, 3.4.5, and 3.6.4.
 * Note: Business state transitions in 3.1.5, 3.2.5, and 3.4.5 remain proposed for stakeholder validation.
 */
import {
  BedStatus,
  DischargeStatus,
  EquipmentAvailability,
  EquipmentCondition,
  ValidationError,
} from './entities.js';

const BED_TRANSITIONS = Object.freeze({
  [BedStatus.READY]: [BedStatus.OCCUPIED, BedStatus.OUT_OF_SERVICE],
  [BedStatus.OCCUPIED]: [BedStatus.CLEANING],
  [BedStatus.CLEANING]: [BedStatus.READY, BedStatus.OUT_OF_SERVICE],
  [BedStatus.OUT_OF_SERVICE]: [BedStatus.CLEANING],
});

const VALID_BED_STATUSES = new Set(Object.values(BedStatus));

export function getAllowedBedTransitions(currentStatus) {
  return BED_TRANSITIONS[currentStatus] ? [...BED_TRANSITIONS[currentStatus]] : [];
}

/**
 * Validates a bed status transition under A1 Section 3.1.5.
 * Unchanged status is treated as a no-op (not an error, not a new transition).
 */
export function validateBedTransition(currentStatus, nextStatus, evidenceNote = '') {
  if (!nextStatus || !String(nextStatus).trim()) {
    throw new ValidationError('Proposed bed status is mandatory and cannot be blank.', 'status');
  }
  const normalizedNext = String(nextStatus).trim();
  if (!VALID_BED_STATUSES.has(normalizedNext)) {
    throw new ValidationError(
      `Unsupported bed status "${normalizedNext}". Recognised states are: Ready, Occupied, Cleaning, Out of service.`,
      'status'
    );
  }
  if (normalizedNext === currentStatus) {
    return { isNoOp: true };
  }
  const allowed = BED_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(normalizedNext)) {
    throw new ValidationError(
      `Prohibited bed transition: ${currentStatus} -> ${normalizedNext}. Allowed next states from ${currentStatus}: ${allowed.join(', ')}.`,
      'status'
    );
  }
  const trimmedEvidence = String(evidenceNote || '').trim();
  if (currentStatus === BedStatus.READY && normalizedNext === BedStatus.OCCUPIED && !trimmedEvidence) {
    throw new ValidationError('Moving a Ready bed to Occupied requires linked occupancy/admission evidence.', 'evidenceNote');
  }
  if (normalizedNext === BedStatus.OUT_OF_SERVICE && !trimmedEvidence) {
    throw new ValidationError('Marking a bed Out of service requires an operational reason.', 'evidenceNote');
  }
  if (currentStatus === BedStatus.OCCUPIED && normalizedNext === BedStatus.CLEANING && !trimmedEvidence) {
    throw new ValidationError('Moving an Occupied bed to Cleaning requires departure/discharge confirmation.', 'evidenceNote');
  }
  if (currentStatus === BedStatus.CLEANING && normalizedNext === BedStatus.READY && !trimmedEvidence) {
    throw new ValidationError('Moving a Cleaning bed to Ready requires readiness/cleaning confirmation.', 'evidenceNote');
  }
  if (currentStatus === BedStatus.OUT_OF_SERVICE && normalizedNext === BedStatus.CLEANING && !trimmedEvidence) {
    throw new ValidationError('Moving an Out of service bed to Cleaning requires a clearance/repair record.', 'evidenceNote');
  }
  return { isNoOp: false };
}

const DISCHARGE_TRANSITIONS = Object.freeze({
  [DischargeStatus.PLANNED]: [DischargeStatus.IN_PROGRESS, DischargeStatus.CANCELLED],
  [DischargeStatus.IN_PROGRESS]: [DischargeStatus.DISCHARGED, DischargeStatus.CANCELLED],
  [DischargeStatus.DISCHARGED]: [],
  [DischargeStatus.CANCELLED]: [],
});

const VALID_DISCHARGE_STATUSES = new Set(Object.values(DischargeStatus));

export function getAllowedDischargeTransitions(currentStatus) {
  return DISCHARGE_TRANSITIONS[currentStatus] ? [...DISCHARGE_TRANSITIONS[currentStatus]] : [];
}

/**
 * Validates discharge status transition and UTC chronology under A1 Section 3.2.5.
 */
export function validateDischargeTransition({
  currentStatus,
  nextStatus,
  admissionAtUtc,
  plannedAtUtc,
  actualAtUtc,
  cancelReason = '',
  nowUtc = new Date().toISOString(),
}) {
  if (!nextStatus || !String(nextStatus).trim()) {
    throw new ValidationError('Discharge status is required.', 'dischargeStatus');
  }
  if (!VALID_DISCHARGE_STATUSES.has(nextStatus)) {
    throw new ValidationError(`Unsupported discharge status "${nextStatus}".`, 'dischargeStatus');
  }

  if (nextStatus !== currentStatus) {
    const allowed = DISCHARGE_TRANSITIONS[currentStatus] || [];
    if (!allowed.includes(nextStatus)) {
      throw new ValidationError(
        `Prohibited discharge transition: ${currentStatus} -> ${nextStatus}. Terminal states cannot be reopened without an authorised exception.`,
        'dischargeStatus'
      );
    }
  }

  const admMs = Date.parse(admissionAtUtc);
  const nowMs = Date.parse(nowUtc);

  if (plannedAtUtc) {
    const planMs = Date.parse(plannedAtUtc);
    if (Number.isNaN(planMs)) {
      throw new ValidationError('Planned discharge date/time is invalid.', 'plannedAt');
    }
    if (planMs < admMs) {
      throw new ValidationError('Planned discharge time cannot be earlier than admission time.', 'plannedAt');
    }
  }

  if (nextStatus === DischargeStatus.DISCHARGED) {
    if (!actualAtUtc || !String(actualAtUtc).trim()) {
      throw new ValidationError('Actual departure time (actualAt) is required when marking a stay Discharged.', 'actualAt');
    }
    const actMs = Date.parse(actualAtUtc);
    if (Number.isNaN(actMs)) {
      throw new ValidationError('Actual departure time is invalid.', 'actualAt');
    }
    if (actMs < admMs) {
      throw new ValidationError('Actual discharge time cannot be earlier than admission time.', 'actualAt');
    }
    if (actMs > nowMs) {
      throw new ValidationError('Actual discharge time cannot be in the future.', 'actualAt');
    }
  } else {
    if (actualAtUtc && String(actualAtUtc).trim()) {
      throw new ValidationError(`Actual departure time must be empty when status is ${nextStatus}.`, 'actualAt');
    }
  }

  if (nextStatus === DischargeStatus.CANCELLED && !String(cancelReason || '').trim()) {
    throw new ValidationError('A cancellation reason is required when cancelling discharge.', 'cancelReason');
  }
}

/**
 * Validates staffing count (FR-22: non-negative whole number).
 */
export function validateStaffingCount(rawValue) {
  if (rawValue === '' || rawValue === null || rawValue === undefined) {
    throw new ValidationError('Staffing count is required and must be a non-negative whole number.', 'availableCount');
  }
  const str = String(rawValue).trim();
  if (!/^\d+$/.test(str)) {
    throw new ValidationError(
      `Invalid staffing count "${rawValue}". Only non-negative whole numbers (0, 1, 2, ...) are accepted.`,
      'availableCount'
    );
  }
  return Number.parseInt(str, 10);
}

const EQUIPMENT_TRANSITIONS = Object.freeze({
  [EquipmentCondition.OPERATIONAL]: [
    EquipmentCondition.FAULT_REPORTED,
    EquipmentCondition.UNDER_MAINTENANCE,
    EquipmentCondition.OUT_OF_SERVICE,
  ],
  [EquipmentCondition.FAULT_REPORTED]: [
    EquipmentCondition.UNDER_MAINTENANCE,
    EquipmentCondition.OUT_OF_SERVICE,
    EquipmentCondition.OPERATIONAL,
  ],
  [EquipmentCondition.UNDER_MAINTENANCE]: [
    EquipmentCondition.OPERATIONAL,
    EquipmentCondition.OUT_OF_SERVICE,
  ],
  [EquipmentCondition.OUT_OF_SERVICE]: [EquipmentCondition.UNDER_MAINTENANCE],
  [EquipmentCondition.UNKNOWN]: [
    EquipmentCondition.OPERATIONAL,
    EquipmentCondition.FAULT_REPORTED,
    EquipmentCondition.UNDER_MAINTENANCE,
    EquipmentCondition.OUT_OF_SERVICE,
  ],
});

const RECOGNIZED_CONDITIONS = new Set([
  EquipmentCondition.OPERATIONAL,
  EquipmentCondition.FAULT_REPORTED,
  EquipmentCondition.UNDER_MAINTENANCE,
  EquipmentCondition.OUT_OF_SERVICE,
]);

const RECOGNIZED_AVAILABILITIES = new Set(Object.values(EquipmentAvailability));

/**
 * Validates equipment condition, availability, and evidence under A1 Section 3.4.5.
 */
export function validateEquipmentUpdate({
  currentCondition,
  nextCondition,
  nextAvailability,
  locationExists,
  locationId,
  reason = '',
}) {
  if (!locationId || !locationExists) {
    throw new ValidationError(`Unknown or inactive equipment location "${locationId}".`, 'locationId');
  }
  if (!nextCondition || !RECOGNIZED_CONDITIONS.has(nextCondition)) {
    throw new ValidationError(
      `Unsupported equipment condition "${nextCondition}". Users must choose a recognised condition (Operational, Fault reported, Under maintenance, Out of service).`,
      'condition'
    );
  }
  if (!RECOGNIZED_AVAILABILITIES.has(nextAvailability)) {
    throw new ValidationError(`Unsupported availability flag "${nextAvailability}".`, 'availability');
  }

  if (nextCondition !== currentCondition) {
    const allowed = EQUIPMENT_TRANSITIONS[currentCondition] || [];
    if (!allowed.includes(nextCondition)) {
      throw new ValidationError(
        `Prohibited equipment transition: ${currentCondition} -> ${nextCondition}. Equipment cannot move directly from Out of service to Operational.`,
        'condition'
      );
    }
  }

  if (nextCondition !== EquipmentCondition.OPERATIONAL && nextAvailability !== EquipmentAvailability.UNAVAILABLE) {
    throw new ValidationError(
      `Incompatible status and availability: equipment with condition "${nextCondition}" must remain Unavailable.`,
      'availability'
    );
  }

  const trimmedReason = String(reason || '').trim();
  if (
    nextCondition === EquipmentCondition.OPERATIONAL &&
    (currentCondition === EquipmentCondition.FAULT_REPORTED || currentCondition === EquipmentCondition.UNDER_MAINTENANCE) &&
    !trimmedReason
  ) {
    throw new ValidationError('Returning equipment to Operational requires documented/signed clearance.', 'reason');
  }
  if (nextCondition === EquipmentCondition.OUT_OF_SERVICE && !trimmedReason) {
    throw new ValidationError('Marking equipment Out of service requires an operational reason.', 'reason');
  }
  if (
    nextCondition === EquipmentCondition.OPERATIONAL &&
    nextAvailability === EquipmentAvailability.UNAVAILABLE &&
    !trimmedReason
  ) {
    throw new ValidationError('Keeping Operational equipment Unavailable requires an approved reason.', 'reason');
  }
}
