/**
 * Application Service for F05 Power BI Reporting & Customisation (UC-09, UC-10).
 */
import { DashboardConfig, SavedReportView, ValidationError } from './entities.js';

export class ReportingService {
  constructor({
    bedRepo,
    dischargeRepo,
    staffingRepo,
    equipRepo,
    reportingRepo,
    powerBiAdapter,
    authGuard,
    policy,
    unitOfWork,
    auditService,
    failureLogger,
    simConfig,
  }) {
    this.bedRepo = bedRepo;
    this.dischargeRepo = dischargeRepo;
    this.staffingRepo = staffingRepo;
    this.equipRepo = equipRepo;
    this.reportingRepo = reportingRepo;
    this.powerBiAdapter = powerBiAdapter;
    this.authGuard = authGuard;
    this.policy = policy;
    this.unitOfWork = unitOfWork;
    this.auditService = auditService;
    this.failureLogger = failureLogger;
    this.simConfig = simConfig;
  }

  getOperationalDashboard(session, filter = {}) {
    this.authGuard.requirePermission(session, 'report:view');
    const capabilities = this.policy.getAllowedReportingOptions(session);
    const allowedDeptIds = capabilities.departments;
    const requestedDepts = filter.departmentId && filter.departmentId !== 'ALL'
      ? [filter.departmentId]
      : allowedDeptIds;

    if (filter.departmentId && filter.departmentId !== 'ALL' && !allowedDeptIds.includes(filter.departmentId)) {
      this.failureLogger.logEvent('AUTH_DENIED', session.userId, `ReportDept:${filter.departmentId}`, 'Department outside reporting scope');
      throw new ValidationError(`Department "${filter.departmentId}" is restricted for your role.`, 'departmentId');
    }

    const metrics = capabilities.metrics.map((m) => m.id);
    try {
      return this.powerBiAdapter.requestVisualisations({
        metrics,
        departments: requestedDepts,
        period: filter.period || '24h',
        snapshot: {
          beds: this.bedRepo.findAll().filter((b) => this.policy.isWardPermitted(session, b.wardId)),
          stays: this.dischargeRepo.findAll().filter((s) => this.policy.isWardPermitted(session, s.wardId)),
          staffing: this.staffingRepo.findAll().filter((st) => this.policy.isDepartmentPermitted(session, st.departmentId)),
          equipment: this.equipRepo.findAll(),
        },
      });
    } catch (err) {
      this.failureLogger.logEvent('EXTERNAL_FAIL', session.userId, 'PowerBIAdapter', err.message);
      throw err;
    }
  }

  getCustomiseOptions(session) {
    this.authGuard.requirePermission(session, 'report:customise');
    return {
      capabilities: this.policy.getAllowedReportingOptions(session),
      personalViewsEnabled: this.simConfig.personalViewsEnabled,
      savedView: this.reportingRepo.getSavedView(session.userId),
    };
  }

  _validateReportConfig(session, config) {
    const caps = this.policy.getAllowedReportingOptions(session);
    const allowedMetricIds = new Set(caps.metrics.map((m) => m.id));
    const allowedLayoutIds = new Set(caps.layouts.map((l) => l.id));
    const allowedDeptIds = new Set(caps.departments);

    if (!config.metrics || config.metrics.length === 0) {
      throw new ValidationError('Select at least one metric to preview or save.', 'metrics');
    }
    for (const m of config.metrics) {
      if (!allowedMetricIds.has(m)) {
        throw new ValidationError(`Metric "${m}" is restricted or unsupported for role "${session.role}".`, 'metrics');
      }
    }
    if (!allowedLayoutIds.has(config.layout)) {
      throw new ValidationError(`Layout "${config.layout}" is restricted or unsupported for role "${session.role}".`, 'layout');
    }
    for (const d of config.departmentIds || []) {
      if (!allowedDeptIds.has(d)) {
        throw new ValidationError(`Department filter "${d}" is restricted for role "${session.role}".`, 'departmentIds');
      }
    }
  }

  previewCustomReport(session, configInput) {
    this.authGuard.requirePermission(session, 'report:customise');
    const config = new DashboardConfig(configInput);
    try {
      this._validateReportConfig(session, config);
    } catch (err) {
      this.failureLogger.logEvent('VALIDATION_REJECTED', session.userId, 'ReportPreview', err.message);
      throw err;
    }

    const depts = config.departmentIds.length > 0 ? config.departmentIds : session.departmentScope;
    try {
      const result = this.powerBiAdapter.requestVisualisations({
        metrics: config.metrics,
        departments: depts,
        period: config.period,
        snapshot: {
          beds: this.bedRepo.findAll().filter((b) => this.policy.isWardPermitted(session, b.wardId)),
          stays: this.dischargeRepo.findAll().filter((s) => this.policy.isWardPermitted(session, s.wardId)),
          staffing: this.staffingRepo.findAll().filter((st) => this.policy.isDepartmentPermitted(session, st.departmentId)),
          equipment: this.equipRepo.findAll(),
        },
      });
      return { preview: result, config };
    } catch (err) {
      this.failureLogger.logEvent('EXTERNAL_FAIL', session.userId, 'PowerBIAdapter:Preview', err.message);
      throw err;
    }
  }

  savePersonalView(session, configInput, viewName = 'My Operational View') {
    this.authGuard.requirePermission(session, 'report:customise');
    if (!this.simConfig.personalViewsEnabled) {
      throw new ValidationError('Personal saved views are currently disabled (Should feature toggle).', 'personalViews');
    }
    const config = new DashboardConfig(configInput);
    this._validateReportConfig(session, config);

    return this.unitOfWork.runTransaction(session.userId, `SavedReportView:${session.userId}`, (draft) => {
      const existing = this.reportingRepo.getSavedView(session.userId, draft);
      const view = new SavedReportView({
        viewId: existing ? existing.viewId : `VIEW-${session.userId}`,
        ownerId: session.userId,
        name: String(viewName || 'My Operational View').trim(),
        config,
        version: existing ? existing.version + 1 : 1,
        updatedAtUtc: new Date().toISOString(),
      });
      this.reportingRepo.saveView(view, draft);
      const audit = this.auditService.recordChange(draft, session.userId, 'SavedReportView', view.viewId, existing, view, 'Personal view saved');
      return { savedView: view, audit };
    });
  }
}
