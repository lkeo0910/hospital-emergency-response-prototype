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
    this.resetScreen();
  }

  resetScreen() {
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
      focusTarget: null,
    };
  }

  async loadDashboard(filter = this.state.filter, view, focusHint = null) {
    this.state.filter = { ...this.state.filter, ...filter };
    this.state.loading = true;
    this.state.dashboardError = null;
    this.state.selectedVisualDetail = null;
    this.state.focusTarget = null;
    view.render(this.getDashboardViewModel());

    const requestState = this.state;
    await this.simDelay();
    if (this.state !== requestState) return;
    try {
      this.state.dashboardResult = this.reportingService.getOperationalDashboard(this.getSession(), this.state.filter);
      this.state.loading = false;
      this.state.focusTarget = focusHint === 'retry' || focusHint === 'dept' ? 'dept' : null;
    } catch (err) {
      this.state.loading = false;
      this.state.dashboardError = err.message;
      this.state.dashboardResult = null;
      this.state.focusTarget = focusHint === 'retry' ? 'retry' : null;
    }
    view.render(this.getDashboardViewModel());
  }

  selectVisual(visualId, view) {
    if (!this.state.dashboardResult) return;
    if (this.state.selectedVisualDetail && this.state.selectedVisualDetail.id === visualId) {
      this.closeVisual(view);
      return;
    }
    this.state.selectedVisualDetail = this.state.dashboardResult.visuals.find((v) => v.id === visualId) || null;
    this.state.focusTarget = this.state.selectedVisualDetail ? { type: 'detail-close', visId: visualId } : null;
    view.render(this.getDashboardViewModel());
  }

  closeVisual(view) {
    const prevId = this.state.selectedVisualDetail?.id || null;
    this.state.selectedVisualDetail = null;
    this.state.focusTarget = prevId ? { type: 'inspect', visId: prevId } : null;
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
    this.state.focusTarget = null;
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

  previewReport(configInput, view, interactive = false) {
    this.state.customiseDraft = { ...configInput };
    this.state.customiseError = null;
    this.state.customiseField = null;
    this.state.customiseBanner = null;
    this.state.focusTarget = null;
    try {
      const res = this.reportingService.previewCustomReport(this.getSession(), configInput);
      this.state.previewResult = res.preview;
      if (interactive) {
        this.state.focusTarget = 'preview';
      }
    } catch (err) {
      this.state.previewResult = null;
      this.state.customiseError = err.message;
      this.state.customiseField = err.field || null;
      this.state.focusTarget = 'error-field';
    }
    view.render(this.getCustomiseViewModel());
  }

  savePersonalView(configInput, viewName, view) {
    this.state.customiseDraft = { ...configInput };
    this.state.customiseError = null;
    this.state.customiseField = null;
    this.state.focusTarget = null;
    try {
      const res = this.reportingService.savePersonalView(this.getSession(), configInput, viewName);
      this.state.savedView = res.savedView;
      this.state.customiseBanner = {
        type: 'success',
        text: `Personal view "${res.savedView.name}" saved (v${res.savedView.version}). Reopening restores this configuration.`,
      };
      this.state.focusTarget = 'banner';
    } catch (err) {
      this.state.customiseError = err.message;
      this.state.customiseField = err.field || null;
      this.state.focusTarget = 'error-field';
    }
    view.render(this.getCustomiseViewModel());
  }

  cancelCustomise(view) {
    this.openCustomise(view);
    this.state.customiseBanner = {
      type: 'info',
      text: 'Customisation edits discarded. Any previously saved personal view remains unchanged.',
    };
    this.state.focusTarget = 'banner';
    view.render(this.getCustomiseViewModel());
  }

  consumeFocusTarget() {
    const ft = this.state.focusTarget;
    this.state.focusTarget = null;
    return ft;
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
    const deptById = new Map(this.refRepo.findByCategory('Department').map((d) => [d.id, d.name]));
    const departmentItems = opts.capabilities.departments.map((id) => ({
      id,
      name: deptById.get(id) || id,
    }));
    return {
      ...this.state,
      capabilities: opts.capabilities,
      departmentItems,
      personalViewsEnabled: opts.personalViewsEnabled,
      savedView: opts.savedView,
      session,
    };
  }
}
