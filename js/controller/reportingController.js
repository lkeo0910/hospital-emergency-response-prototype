/**
 * ReportingController handles UC-09 (Analyse operational dashboard) and UC-10 (Customise dashboard or report).
 */
export class ReportingController {
  constructor({ reportingService, refRepo, policy, getSession, simDelay }) {
    this.reportingService = reportingService;
    this.refRepo = refRepo;
    this.policy = policy;
    this.getSession = getSession;
    this.simDelay = simDelay;
    this.state = {
      filter: { departmentId: 'ALL', period: '24h' },
      loading: false,
      dashboardError: null,
      dashboardResult: null,
      selectedVisualDetail: null,
      customiseDraft: null,
      previewResult: null,
      customiseError: null,
      customiseField: null,
      customiseBanner: null,
      personalViewsEnabled: true,
      savedView: null,
      capabilities: null,
    };
  }

  async loadDashboard(filter = this.state.filter, view) {
    this.state.filter = { ...this.state.filter, ...filter };
    this.state.loading = true;
    this.state.dashboardError = null;
    view.render(this.getDashboardViewModel());

    await this.simDelay();
    try {
      this.state.dashboardResult = this.reportingService.getOperationalDashboard(this.getSession(), this.state.filter);
      this.state.loading = false;
    } catch (err) {
      this.state.loading = false;
      this.state.dashboardError = err.message;
      this.state.dashboardResult = null;
    }
    view.render(this.getDashboardViewModel());
  }

  selectVisual(visualId, view) {
    if (!this.state.dashboardResult) return;
    this.state.selectedVisualDetail = this.state.dashboardResult.visuals.find((v) => v.id === visualId) || null;
    view.render(this.getDashboardViewModel());
  }

  openCustomise(view) {
    const session = this.getSession();
    const opts = this.reportingService.getCustomiseOptions(session);
    this.state.capabilities = opts.capabilities;
    this.state.personalViewsEnabled = opts.personalViewsEnabled;
    this.state.savedView = opts.savedView;
    this.state.customiseError = null;
    this.state.customiseField = null;
    this.state.customiseBanner = null;
    this.state.previewResult = null;
    const base = opts.savedView
      ? structuredClone(opts.savedView.config)
      : {
          metrics: opts.capabilities.metrics.slice(0, 3).map((m) => m.id),
          departmentIds: [...opts.capabilities.departments],
          period: '24h',
          layout: opts.capabilities.layouts[0]?.id || 'grid',
        };
    this.state.customiseDraft = base;
    view.render(this.getCustomiseViewModel());
  }

  previewReport(configInput, view) {
    this.state.customiseDraft = { ...configInput };
    this.state.customiseError = null;
    this.state.customiseField = null;
    this.state.customiseBanner = null;
    try {
      const res = this.reportingService.previewCustomReport(this.getSession(), configInput);
      this.state.previewResult = res.preview;
    } catch (err) {
      this.state.previewResult = null;
      this.state.customiseError = err.message;
      this.state.customiseField = err.field || null;
    }
    view.render(this.getCustomiseViewModel());
  }

  savePersonalView(configInput, viewName, view) {
    this.state.customiseError = null;
    this.state.customiseField = null;
    try {
      const res = this.reportingService.savePersonalView(this.getSession(), configInput, viewName);
      this.state.savedView = res.savedView;
      this.state.customiseBanner = {
        type: 'success',
        text: `Personal view "${res.savedView.name}" saved (v${res.savedView.version}). Reopening restores this configuration.`,
      };
    } catch (err) {
      this.state.customiseError = err.message;
      this.state.customiseField = err.field || null;
    }
    view.render(this.getCustomiseViewModel());
  }

  cancelCustomise(view) {
    this.openCustomise(view);
    this.state.customiseBanner = {
      type: 'info',
      text: 'Customisation edits discarded. Any previously saved personal view remains unchanged.',
    };
    view.render(this.getCustomiseViewModel());
  }

  getDashboardViewModel() {
    const session = this.getSession();
    return {
      ...this.state,
      departments: this.refRepo.findByCategory('Department').filter((d) => d.active && this.policy.isDepartmentPermitted(session, d.id)),
      session,
    };
  }

  getCustomiseViewModel() {
    const session = this.getSession();
    const opts = this.reportingService.getCustomiseOptions(session);
    return {
      ...this.state,
      capabilities: opts.capabilities,
      personalViewsEnabled: opts.personalViewsEnabled,
      savedView: opts.savedView,
      session,
    };
  }
}
