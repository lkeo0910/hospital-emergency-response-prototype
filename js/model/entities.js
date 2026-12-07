/**
 * Domain enumerations, errors, and core entity definitions for Hospital Emergency Response.
 * Class and method names align directly with M2 Class Diagrams and Sequence Diagrams.
 */

export const BedStatus = Object.freeze({
  READY: 'Ready',
  OCCUPIED: 'Occupied',
  CLEANING: 'Cleaning',
  OUT_OF_SERVICE: 'Out of service',
});

export const DischargeStatus = Object.freeze({
  PLANNED: 'Planned',
  IN_PROGRESS: 'In progress',
  DISCHARGED: 'Discharged',
  CANCELLED: 'Cancelled',
});

export const EquipmentCondition = Object.freeze({
  OPERATIONAL: 'Operational',
  FAULT_REPORTED: 'Fault reported',
  UNDER_MAINTENANCE: 'Under maintenance',
  OUT_OF_SERVICE: 'Out of service',
  UNKNOWN: 'Unknown',
});

export const EquipmentAvailability = Object.freeze({
  AVAILABLE: 'Available',
  IN_USE: 'In use',
  UNAVAILABLE: 'Unavailable',
});

export const RoleName = Object.freeze({
  HOSPITAL_STAFF: 'Hospital staff',
  WARD_STAFF: 'Authorised ward staff',
  STAFFING_COORDINATOR: 'Staffing coordinator',
  EQUIPMENT_COORDINATOR: 'Equipment coordinator',
  HOSPITAL_ADMIN: 'Hospital administrator',
  RESTRICTED_REPORTER: 'Restricted reporting staff',
});

export const ReferenceCategory = Object.freeze({
  WARD: 'Ward',
  STAFF_ROLE: 'StaffRole',
  EQUIPMENT_TYPE: 'EquipmentType',
  DEPARTMENT: 'Department',
  SHIFT: 'Shift',
  LOCATION: 'Location',
});

export const SyncEventOutcome = Object.freeze({
  ACCEPTED: 'Accepted',
  DUPLICATE_SKIPPED: 'Duplicate/Skipped',
  REJECTED: 'Rejected',
  CONFLICT_REVIEW: 'Conflicting/Review',
  FAILED: 'Failed',
});

export class DomainError extends Error {
  constructor(code, message, details = null) {
    super(message);
    this.name = 'DomainError';
    this.code = code;
    this.details = details;
  }
}

export class AuthorisationError extends DomainError {
  constructor(message, details = null) {
    super('AUTH_DENIED', message, details);
    this.name = 'AuthorisationError';
  }
}

export class ValidationError extends DomainError {
  constructor(message, field = null, details = null) {
    super('VALIDATION_FAILED', message, { field, ...details });
    this.name = 'ValidationError';
    this.field = field;
  }
}

export class ConcurrencyError extends DomainError {
  constructor(message, latestRecord) {
    super('VERSION_CONFLICT', message, { latestRecord });
    this.name = 'ConcurrencyError';
    this.latestRecord = latestRecord;
  }
}

export class PersistenceError extends DomainError {
  constructor(message) {
    super('PERSISTENCE_FAILED', message);
    this.name = 'PersistenceError';
  }
}

export class ExternalServiceError extends DomainError {
  constructor(serviceName, message, code = 'EXTERNAL_UNAVAILABLE') {
    super(code, message, { serviceName });
    this.name = 'ExternalServiceError';
    this.serviceName = serviceName;
  }
}

/**
 * Represents a hospital bed resource (F01).
 * Only beds in status 'Ready' count as available.
 */
export class Bed {
  constructor({ bedId, wardId, category, status, version = 1, updatedAtUtc = null, updatedBy = '', evidenceNote = '' }) {
    this.bedId = bedId;
    this.wardId = wardId;
    this.category = category;
    this.status = status;
    this.version = version;
    this.updatedAtUtc = updatedAtUtc;
    this.updatedBy = updatedBy;
    this.evidenceNote = evidenceNote;
  }

  isAvailable() {
    return this.status === BedStatus.READY;
  }
}

/**
 * Minimal hospital-stay record required for discharge coordination (F02).
 * Does not represent a full Electronic Health Record (EHR).
 */
export class HospitalStay {
  constructor({
    stayId,
    wardId,
    bedId,
    admissionAtUtc,
    dischargeStatus,
    plannedAtUtc = null,
    actualAtUtc = null,
    cancelReason = '',
    version = 1,
    updatedAtUtc,
    updatedBy = '',
  }) {
    this.stayId = stayId;
    this.wardId = wardId;
    this.bedId = bedId;
    this.admissionAtUtc = admissionAtUtc;
    this.dischargeStatus = dischargeStatus;
    this.plannedAtUtc = plannedAtUtc;
    this.actualAtUtc = actualAtUtc;
    this.cancelReason = cancelReason;
    this.version = version;
    this.updatedAtUtc = updatedAtUtc;
    this.updatedBy = updatedBy;
  }
}

/**
 * Operational staffing count for a Department + StaffRole + Shift combination (F03).
 */
export class StaffingLevel {
  constructor({ recordId, departmentId, roleId, shiftId, availableCount, version = 1, updatedAtUtc, updatedBy = '' }) {
    this.recordId = recordId;
    this.departmentId = departmentId;
    this.roleId = roleId;
    this.shiftId = shiftId;
    this.availableCount = availableCount;
    this.version = version;
    this.updatedAtUtc = updatedAtUtc;
    this.updatedBy = updatedBy;
  }
}

/**
 * Critical medical equipment item with separate condition and availability fields (F04).
 */
export class Equipment {
  constructor({
    equipmentId,
    typeId,
    locationId,
    condition = EquipmentCondition.UNKNOWN,
    availability = EquipmentAvailability.UNAVAILABLE,
    reason = '',
    version = 1,
    updatedAtUtc = null,
    updatedBy = '',
  }) {
    this.equipmentId = equipmentId;
    this.typeId = typeId;
    this.locationId = locationId;
    this.condition = condition;
    this.availability = availability;
    this.reason = reason;
    this.version = version;
    this.updatedAtUtc = updatedAtUtc;
    this.updatedBy = updatedBy;
  }
}

/**
 * Generalisation base for knowledge-level reference entries (F06 UC-11).
 */
export class ReferenceItem {
  constructor({ id, category, name, code = '', active = true, version = 1, updatedAtUtc, updatedBy = '' }) {
    this.id = id;
    this.category = category;
    this.name = name;
    this.code = code || id;
    this.active = active;
    this.version = version;
    this.updatedAtUtc = updatedAtUtc;
    this.updatedBy = updatedBy;
  }
}

export class DashboardConfig {
  constructor({ metrics = [], departmentIds = [], period = '24h', layout = 'grid' }) {
    this.metrics = metrics;
    this.departmentIds = departmentIds;
    this.period = period;
    this.layout = layout;
  }
}

export class SavedReportView {
  constructor({ viewId, ownerId, name, config, version = 1, updatedAtUtc }) {
    this.viewId = viewId;
    this.ownerId = ownerId;
    this.name = name;
    this.config = config;
    this.version = version;
    this.updatedAtUtc = updatedAtUtc;
  }
}

export class UserSession {
  constructor({
    userId,
    displayName,
    role,
    wardScope = [],
    departmentScope = [],
    restrictedMetrics = [],
    restrictedFilters = [],
    restrictedLayouts = [],
    canCustomiseReports = true,
  }) {
    this.userId = userId;
    this.displayName = displayName;
    this.role = role;
    this.wardScope = wardScope;
    this.departmentScope = departmentScope;
    this.restrictedMetrics = restrictedMetrics;
    this.restrictedFilters = restrictedFilters;
    this.restrictedLayouts = restrictedLayouts;
    this.canCustomiseReports = canCustomiseReports;
  }
}

export class AuditEntry {
  constructor({ auditId, entityType, entityId, actorId, timestampUtc, beforeValue, afterValue, reason = '' }) {
    this.auditId = auditId;
    this.entityType = entityType;
    this.entityId = entityId;
    this.actorId = actorId;
    this.timestampUtc = timestampUtc;
    this.beforeValue = beforeValue;
    this.afterValue = afterValue;
    this.reason = reason;
  }
}

export class FailureLogEntry {
  constructor({ logId, category, actorId, target, detail, timestampUtc }) {
    this.logId = logId;
    this.category = category;
    this.actorId = actorId;
    this.target = target;
    this.detail = detail;
    this.timestampUtc = timestampUtc;
  }
}

export class SyncEvent {
  constructor({ sourceSystem, externalId, changeId, sourceUpdatedAtUtc, targetType, payload, outcome = null, reason = '' }) {
    this.sourceSystem = sourceSystem;
    this.externalId = externalId;
    this.changeId = changeId;
    this.eventKey = `${sourceSystem}::${externalId}::${changeId}`;
    this.sourceUpdatedAtUtc = sourceUpdatedAtUtc;
    this.targetType = targetType;
    this.payload = payload;
    this.outcome = outcome;
    this.reason = reason;
  }
}

export class SyncConflictRecord {
  constructor({ conflictId, runId, eventKey, entityType, entityId, field, incomingValue, currentValue, sourceSystem, receivedAtUtc, reason, reviewStatus = 'Pending review' }) {
    this.conflictId = conflictId;
    this.runId = runId;
    this.eventKey = eventKey;
    this.entityType = entityType;
    this.entityId = entityId;
    this.field = field;
    this.incomingValue = incomingValue;
    this.currentValue = currentValue;
    this.sourceSystem = sourceSystem;
    this.receivedAtUtc = receivedAtUtc;
    this.reason = reason;
    this.reviewStatus = reviewStatus;
  }
}

export class SyncRunSummary {
  constructor({
    runId,
    connectionId,
    startedAtUtc,
    completedAtUtc = null,
    status = 'Running',
    acceptedCount = 0,
    duplicateCount = 0,
    rejectedCount = 0,
    conflictCount = 0,
    failedCount = 0,
    lastSuccessUpdated = false,
    errorMessage = '',
  }) {
    this.runId = runId;
    this.connectionId = connectionId;
    this.startedAtUtc = startedAtUtc;
    this.completedAtUtc = completedAtUtc;
    this.status = status;
    this.acceptedCount = acceptedCount;
    this.duplicateCount = duplicateCount;
    this.rejectedCount = rejectedCount;
    this.conflictCount = conflictCount;
    this.failedCount = failedCount;
    this.lastSuccessUpdated = lastSuccessUpdated;
    this.errorMessage = errorMessage;
  }
}
