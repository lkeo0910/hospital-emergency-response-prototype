/**
 * Role-based authorisation policy, scope filter, audit service, and separate security/failure log.
 * Satisfies NFR-04 (server-equivalent controller/service guard) and NFR-06 (audit retention vs failure logs).
 */
import { AuditEntry, AuthorisationError, FailureLogEntry, RoleName } from './entities.js';

const PERMISSIONS = Object.freeze({
  [RoleName.HOSPITAL_STAFF]: new Set(['bed:view', 'discharge:view', 'staffing:view', 'equipment:view', 'report:view', 'report:customise']),
  [RoleName.WARD_STAFF]: new Set(['bed:view', 'bed:update', 'discharge:view', 'discharge:update', 'staffing:view', 'equipment:view', 'report:view', 'report:customise']),
  [RoleName.STAFFING_COORDINATOR]: new Set(['bed:view', 'discharge:view', 'staffing:view', 'staffing:update', 'equipment:view', 'report:view', 'report:customise']),
  [RoleName.EQUIPMENT_COORDINATOR]: new Set(['bed:view', 'discharge:view', 'staffing:view', 'equipment:view', 'equipment:update', 'report:view', 'report:customise']),
  [RoleName.HOSPITAL_ADMIN]: new Set([
    'bed:view', 'bed:update', 'discharge:view', 'discharge:update',
    'staffing:view', 'staffing:update', 'equipment:view', 'equipment:update',
    'report:view', 'report:customise', 'admin:manage', 'sync:execute', 'audit:view',
  ]),
  [RoleName.RESTRICTED_REPORTER]: new Set(['bed:view', 'staffing:view', 'equipment:view', 'report:view', 'report:customise']),
});

export class SecurityFailureLogger {
  constructor(store) {
    this.store = store;
  }

  logEvent(category, actorId, target, detail) {
    const entry = new FailureLogEntry({
      logId: `FAIL-${String(this.store.failureLogs.length + 1).padStart(4, '0')}`,
      category,
      actorId: actorId || 'anonymous',
      target,
      detail,
      timestampUtc: new Date().toISOString(),
    });
    this.store.failureLogs.unshift(entry);
    return entry;
  }

  listLogs() {
    return [...this.store.failureLogs];
  }
}

export class PermissionPolicy {
  hasCapability(session, action) {
    if (!session || !session.role) return false;
    const caps = PERMISSIONS[session.role];
    return Boolean(caps && caps.has(action));
  }

  isWardPermitted(session, wardId) {
    if (!session || !wardId) return false;
    return session.wardScope.includes(wardId);
  }

  isDepartmentPermitted(session, departmentId) {
    if (!session || !departmentId) return false;
    return session.departmentScope.includes(departmentId);
  }

  getAllowedReportingOptions(session) {
    const allMetrics = [
      { id: 'readyBeds', label: 'Ready Beds' },
      { id: 'occupiedBeds', label: 'Occupied Beds' },
      { id: 'staffingTotal', label: 'Available Staff Count' },
      { id: 'operationalEquip', label: 'Operational Equipment' },
      { id: 'dischargeDelayMinutes', label: 'Overdue Discharges' },
    ];
    const allLayouts = [
      { id: 'grid', label: 'Standard Operational Grid' },
      { id: 'compact', label: 'Compact Shift Summary' },
      { id: 'executive-dense', label: 'Executive High-Density View' },
    ];
    return {
      metrics: allMetrics.filter((m) => !session.restrictedMetrics.includes(m.id)),
      departments: session.departmentScope,
      layouts: allLayouts.filter((l) => !session.restrictedLayouts.includes(l.id)),
    };
  }
}

export class AuthGuard {
  constructor(policy, failureLogger) {
    this.policy = policy;
    this.failureLogger = failureLogger;
  }

  requirePermission(session, action, scopeType = null, scopeId = null) {
    if (!this.policy.hasCapability(session, action)) {
      const msg = `Permission denied: role "${session ? session.role : 'None'}" is not authorised for "${action}".`;
      this.failureLogger.logEvent('AUTH_DENIED', session?.userId, `${action}:${scopeId || '*'}`, msg);
      throw new AuthorisationError(msg, { action, scopeId });
    }
    if (scopeType === 'ward' && scopeId && !this.policy.isWardPermitted(session, scopeId)) {
      const msg = `Scope denied: user is not permitted to access ward "${scopeId}".`;
      this.failureLogger.logEvent('AUTH_DENIED', session.userId, `${action}:${scopeId}`, msg);
      throw new AuthorisationError(msg, { action, scopeId });
    }
    if (scopeType === 'department' && scopeId && !this.policy.isDepartmentPermitted(session, scopeId)) {
      const msg = `Scope denied: user is not permitted to access department "${scopeId}".`;
      this.failureLogger.logEvent('AUTH_DENIED', session.userId, `${action}:${scopeId}`, msg);
      throw new AuthorisationError(msg, { action, scopeId });
    }
  }
}

export class AuditService {
  constructor(store) {
    this.store = store;
  }

  /**
   * Appends an audit entry inside an active transactional state snapshot.
   * Only persisted when UnitOfWork.commit() succeeds.
   */
  recordChange(draftState, actorId, entityType, entityId, beforeValue, afterValue, reason = '') {
    const entry = new AuditEntry({
      auditId: `AUD-${String(draftState.audits.length + 1).padStart(4, '0')}`,
      entityType,
      entityId,
      actorId,
      timestampUtc: new Date().toISOString(),
      beforeValue: beforeValue ? JSON.parse(JSON.stringify(beforeValue)) : null,
      afterValue: JSON.parse(JSON.stringify(afterValue)),
      reason,
    });
    draftState.audits.unshift(entry);
    return entry;
  }
}
