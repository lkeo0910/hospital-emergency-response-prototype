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
    this.refState = {
      category: ReferenceCategory.WARD,
      items: [],
      selectedId: null,
      formMode: null, // 'create' | 'edit' | null
      formError: null,
      formField: null,
      banner: null,
      accessError: null,
    };
    this.syncState = {
      overview: null,
      lastRun: null,
      banner: null,
      accessError: null,
    };
  }

  loadReferences(category = this.refState.category, view) {
    this.refState.category = category;
    this.refState.accessError = null;
    this.refState.formError = null;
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
    view.render(this.getRefViewModel());
  }

  cancelRefForm(view) {
    this.refState.formMode = null;
    this.refState.formError = null;
    this.refState.banner = { type: 'info', text: 'Reference edit cancelled. Existing knowledge-level data preserved.' };
    view.render(this.getRefViewModel());
  }

  saveReference(dto, view) {
    this.refState.formError = null;
    this.refState.formField = null;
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
    } catch (err) {
      this.refState.formError = err.message;
      this.refState.formField = err.field || null;
    }
    view.render(this.getRefViewModel());
  }

  deactivateReference(id, view) {
    this.refState.formError = null;
    this.refState.banner = null;
    try {
      const res = this.refAdminService.deactivateReference(this.getSession(), this.refState.category, id);
      this.refState.items = this.refAdminService.listByCategory(this.getSession(), this.refState.category);
      this.refState.banner = {
        type: 'success',
        text: `${this.refState.category} "${res.updated.id}" deactivated and recorded in audit trail.`,
      };
    } catch (err) {
      this.refState.banner = { type: 'error', text: err.message };
    }
    view.render(this.getRefViewModel());
  }

  loadSync(view) {
    this.syncState.accessError = null;
    try {
      this.syncState.overview = this.syncService.getOverview(this.getSession());
    } catch (err) {
      this.syncState.overview = null;
      this.syncState.accessError = err.message;
    }
    view.render(this.getSyncViewModel());
  }

  startSync(connectionId, view) {
    this.syncState.banner = null;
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
          text: `Sync ${result.summary.runId} completed. Accepted: ${result.summary.acceptedCount}, Skipped: ${result.summary.duplicateCount}, Rejected: ${result.summary.rejectedCount}, Conflicts: ${result.summary.conflictCount}.`,
        };
      }
    } catch (err) {
      this.syncState.banner = { type: 'error', text: err.message };
    }
    view.render(this.getSyncViewModel());
  }

  getRefViewModel() {
    const selectedItem = this.refState.items.find((i) => i.id === this.refState.selectedId) || null;
    return {
      ...this.refState,
      selectedItem,
      categories: Object.values(ReferenceCategory),
      session: this.getSession(),
    };
  }

  getSyncViewModel() {
    return {
      ...this.syncState,
      session: this.getSession(),
      audits: this.policy.hasCapability(this.getSession(), 'audit:view') ? [...this.store.audits].slice(0, 15) : [],
      failureLogs: this.policy.hasCapability(this.getSession(), 'audit:view') ? [...this.store.failureLogs].slice(0, 15) : [],
    };
  }
}
