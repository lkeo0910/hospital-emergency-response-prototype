/**
 * DischargeController handles UC-03 (View discharge information) and UC-04 (Update discharge information).
 */
import { ConcurrencyError } from '../model/entities.js';

export class DischargeController {
  constructor({ dischargeService, refRepo, policy, getSession, simDelay }) {
    this.dischargeService = dischargeService;
    this.refRepo = refRepo;
    this.policy = policy;
    this.getSession = getSession;
    this.simDelay = simDelay;
    this.resetScreen();
  }

  resetScreen() {
    this.state = {
      filter: { wardId: 'ALL', period: 'ALL' },
      loading: false,
      error: null,
      items: [],
      inspectedStay: null,
      editorOpen: false,
      editorDraft: null,
      editorError: null,
      editorField: null,
      conflictRecord: null,
      banner: null,
      lastTrigger: null,
      focusTarget: null,
    };
  }

  async loadDischarges(filter = this.state.filter, view) {
    this.state.filter = { ...this.state.filter, ...filter };
    this.state.loading = true;
    this.state.error = null;
    this.state.focusTarget = null;
    view.render(this.getViewModel());

    const requestState = this.state;
    await this.simDelay();
    if (this.state !== requestState) return;
    try {
      const res = this.dischargeService.queryDischarges(this.getSession(), this.state.filter);
      this.state.items = res.items;
      this.state.loading = false;
    } catch (err) {
      this.state.loading = false;
      this.state.error = err.message;
    }
    view.render(this.getViewModel());
  }

  inspectStay(stayId, view) {
    this.state.banner = null;
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.editorDraft = null;
    try {
      this.state.inspectedStay = { ...this.dischargeService.getStayDetails(this.getSession(), stayId) };
      this.state.editorOpen = false;
      this.state.lastTrigger = 'view';
      this.state.focusTarget = 'detail';
    } catch (err) {
      this.state.inspectedStay = null;
      this.state.banner = { type: 'error', text: err.message };
      this.state.focusTarget = null;
    }
    view.render(this.getViewModel());
  }

  closeDetail(view) {
    const stayId = this.state.inspectedStay ? this.state.inspectedStay.stayId : null;
    this.state.inspectedStay = null;
    this.state.editorOpen = false;
    this.state.editorDraft = null;
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    this.state.focusTarget = stayId ? { type: 'viewBtn', stayId } : null;
    view.render(this.getViewModel());
  }

  openEditor(stayId, view) {
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    this.state.editorDraft = null;
    this.state.banner = null;
    try {
      this.state.inspectedStay = { ...this.dischargeService.getStayDetails(this.getSession(), stayId) };
      this.state.editorOpen = true;
      this.state.lastTrigger = 'edit';
      this.state.focusTarget = 'editor';
    } catch (err) {
      this.state.banner = { type: 'error', text: err.message };
      this.state.focusTarget = null;
    }
    view.render(this.getViewModel());
  }

  cancelEditor(view) {
    const stayId = this.state.inspectedStay ? this.state.inspectedStay.stayId : null;
    const trigger = this.state.lastTrigger;
    this.state.editorOpen = false;
    this.state.inspectedStay = null;
    this.state.editorDraft = null;
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    this.state.banner = { type: 'info', text: 'Discharge update cancelled. Committed stay record and bed status preserved.' };
    this.state.focusTarget = stayId ? { type: trigger === 'view' ? 'viewBtn' : 'editBtn', stayId } : null;
    view.render(this.getViewModel());
  }

  submitUpdate(stayId, payload, expectedVersion, view) {
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    try {
      const res = this.dischargeService.updateDischarge(this.getSession(), stayId, payload, expectedVersion);
      this.state.editorOpen = false;
      this.state.inspectedStay = null;
      this.state.editorDraft = null;
      this.state.banner = {
        type: 'success',
        text: `Stay ${stayId} updated to "${res.updated.dischargeStatus}" (v${res.updated.version}). Linked bed ${res.updated.bedId} readiness was NOT automatically changed.`,
      };
      this.state.items = this.dischargeService.queryDischarges(this.getSession(), this.state.filter).items;
      this.state.focusTarget = { type: 'editBtn', stayId };
    } catch (err) {
      if (err instanceof ConcurrencyError) {
        this.state.conflictRecord = err.latestRecord;
        this.state.inspectedStay = { ...err.latestRecord };
        this.state.editorDraft = null;
      } else {
        this.state.editorDraft = { ...payload };
      }
      this.state.editorError = err.message;
      this.state.editorField = err.field || null;
      this.state.focusTarget = 'editorError';
    }
    view.render(this.getViewModel());
  }

  getViewModel() {
    const session = this.getSession();
    const wards = this.refRepo.findByCategory('Ward').filter((w) => w.active && this.policy.isWardPermitted(session, w.id));
    return {
      ...this.state,
      wards,
      canEdit: this.policy.hasCapability(session, 'discharge:update'),
      session,
    };
  }
}
