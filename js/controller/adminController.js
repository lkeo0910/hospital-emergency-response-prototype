/**
 * AdminController handles UC-11 (Manage system knowledge-level data)
 * and UC-12 (Synchronise hospital system data) plus Audit/Failure log review.
 */
import { ReferenceCategory } from '../model/entities.js';

export class AdminController {
  constructor({ refAdminService, syncService, policy, getSession, store }) {
    this.refAdminService = refAdminService;
    this.syncService = syncService;
    this.policy = policy;
    this.getSession = getSession;
    this.store = store;
    this.resetScreen();
  }

  resetScreen() {
    this.refState = {
      category: ReferenceCategory.WARD,
      items: [],
      selectedId: null,
      formMode: null, // 'create' | 'edit' | null
      formError: null,
      formField: null,
      banner: null,
      accessError: null,
      focusTarget: null,
    };
    this.syncState = {
      overview: null,
      lastRun: null,
      selectedRunId: null,
      banner: null,
      accessError: null,
      focusTarget: null,
    };
  }

  loadReferences(category = this.refState.category, view, focusTab = false) {
    this.refState.category = category;
    this.refState.accessError = null;
    this.refState.formMode = null;
    this.refState.selectedId = null;
    this.refState.formError = null;
    this.refState.formField = null;
    this.refState.focusTarget = focusTab ? { type: 'tab', category } : null;
    try {
      this.refState.items = this.refAdminService.listByCategory(this.getSession(), category);
    } catch (err) {
      this.refState.items = [];
      this.refState.accessError = err.message;
    }
    view.render(this.getRefViewModel());
  }

  openRefForm(mode, id, view) {
    this.refState.formMode = mode;
    this.refState.selectedId = id;
    this.refState.formError = null;
    this.refState.formField = null;
    this.refState.banner = null;
    this.refState.focusTarget = { type: mode === 'create' ? 'ref-id' : 'ref-name', id };
    view.render(this.getRefViewModel());
  }

  cancelRefForm(view) {
    const prevMode = this.refState.formMode;
    const prevId = this.refState.selectedId;
    this.refState.formMode = null;
    this.refState.formError = null;
    this.refState.formField = null;
    this.refState.banner = { type: 'info', text: 'Reference edit cancelled. Existing knowledge-level data preserved.' };
    this.refState.focusTarget = prevMode === 'edit' && prevId ? { type: 'edit-btn', id: prevId } : { type: 'add-btn' };
    view.render(this.getRefViewModel());
  }

  saveReference(dto, view) {
    this.refState.formError = null;
    this.refState.formField = null;
    this.refState.focusTarget = null;
    try {
      const res = this.refAdminService.upsertReference(this.getSession(), this.refState.category, {
        ...dto,
        mode: this.refState.formMode,
      });
      this.refState.formMode = null;
      this.refState.selectedId = res.updated.id;
      this.refState.items = this.refAdminService.listByCategory(this.getSession(), this.refState.category);
      this.refState.banner = {
        type: 'success',
        text: `${this.refState.category} "${res.updated.id}" saved (v${res.updated.version}) with audit entry.`,
      };
      this.refState.focusTarget = { type: 'saved', id: res.updated.id };
    } catch (err) {
      this.refState.formError = err.message;
      this.refState.formField = err.field || null;
      this.refState.focusTarget = { type: 'form-error', field: err.field || 'id' };
    }
    view.render(this.getRefViewModel());
  }

  deactivateReference(id, view) {
    this.refState.formError = null;
    this.refState.banner = null;
    this.refState.focusTarget = null;
    try {
      const res = this.refAdminService.deactivateReference(this.getSession(), this.refState.category, id);
      this.refState.items = this.refAdminService.listByCategory(this.getSession(), this.refState.category);
      this.refState.banner = {
        type: 'success',
        text: `${this.refState.category} "${res.updated.id}" deactivated and recorded in audit trail.`,
      };
      this.refState.focusTarget = { type: 'banner' };
    } catch (err) {
      this.refState.banner = { type: 'error', text: err.message };
      this.refState.focusTarget = { type: 'banner' };
    }
    view.render(this.getRefViewModel());
  }

  loadSync(view) {
    this.syncState.accessError = null;
    this.syncState.focusTarget = null;
    try {
      this.syncState.overview = this.syncService.getOverview(this.getSession());
    } catch (err) {
      this.syncState.overview = null;
      this.syncState.accessError = err.message;
    }
    view.render(this.getSyncViewModel());
  }

  selectSyncRun(runId, view) {
    this.syncState.selectedRunId = runId;
    this.loadSync(view);
  }

  startSync(connectionId, view) {
    this.syncState.selectedRunId = null;
    this.syncState.banner = null;
    this.syncState.focusTarget = null;
    try {
      const result = this.syncService.executeSync(this.getSession(), connectionId);
      this.syncState.lastRun = result.summary;
      this.syncState.overview = this.syncService.getOverview(this.getSession());
      if (result.error) {
        this.syncState.banner = {
          type: 'error',
          text: `Sync ${result.summary.runId} ${result.summary.status}: ${result.error.message} Previous local operational values and last-success timestamp preserved.`,
        };
      } else {
        this.syncState.banner = {
          type: 'success',
          text: `Sync ${result.summary.runId} completed. Accepted: ${result.summary.acceptedCount}, Skipped (duplicate): ${result.summary.duplicateCount}, Rejected: ${result.summary.rejectedCount}, Conflicts: ${result.summary.conflictCount}, Failed: ${result.summary.failedCount}.`,
        };
      }
      this.syncState.focusTarget = 'banner';
    } catch (err) {
      this.syncState.banner = { type: 'error', text: err.message };
      this.syncState.focusTarget = 'banner';
    }
    view.render(this.getSyncViewModel());
  }

  consumeRefFocusTarget() {
    const ft = this.refState.focusTarget;
    this.refState.focusTarget = null;
    return ft;
  }

  consumeSyncFocusTarget() {
    const ft = this.syncState.focusTarget;
    this.syncState.focusTarget = null;
    return ft;
  }

  getRefViewModel() {
    const selectedItem = this.refState.items.find((i) => i.id === this.refState.selectedId) || null;
    const dependenciesById = {};
    for (const item of this.refState.items) {
      dependenciesById[item.id] =
        typeof this.refAdminService.getDependencies === 'function'
          ? this.refAdminService.getDependencies(this.refState.category, item.id)
          : [];
    }
    return {
      ...this.refState,
      selectedItem,
      dependenciesById,
      categories: Object.values(ReferenceCategory),
      session: this.getSession(),
    };
  }

  getSyncViewModel() {
    const { overview, selectedRunId } = this.syncState;
    const run = overview?.summaries.find(item => item.runId === selectedRunId);
    const details = run ? {
      run,
      connection: overview.connections.find(item => item.connectionId === run.connectionId),
      conflicts: overview.conflicts.filter(item => item.runId === selectedRunId),
      rejected: overview.rejectedEvents.filter(item => item.runId === selectedRunId),
    } : null;
    return {
      details,
      ...this.syncState,
      session: this.getSession(),
      audits: this.policy.hasCapability(this.getSession(), 'audit:view') ? [...this.store.audits].slice(0, 15) : [],
      failureLogs: this.policy.hasCapability(this.getSession(), 'audit:view') ? [...this.store.failureLogs].slice(0, 15) : [],
    };
  }
}
