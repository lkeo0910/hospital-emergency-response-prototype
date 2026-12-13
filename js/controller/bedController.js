/**
 * BedController handles UC-01 (View bed availability) and UC-02 (Update bed status).
 */
import { ConcurrencyError } from '../model/entities.js';

export class BedController {
  constructor({ bedService, refRepo, policy, getSession, simDelay }) {
    this.bedService = bedService;
    this.refRepo = refRepo;
    this.policy = policy;
    this.getSession = getSession;
    this.simDelay = simDelay;
    this.resetScreen();
  }

  resetScreen() {
    this.state = {
      filter: { wardId: 'ALL', category: 'ALL' },
      loading: false,
      error: null,
      items: [],
      availableCount: 0,
      freshnessThresholdNote: '',
      selectedBed: null,
      editorOpen: false,
      editorError: null,
      editorField: null,
      conflictRecord: null,
      banner: null,
      focusTarget: null,
    };
  }

  async loadBeds(filter = this.state.filter, view) {
    this.state.filter = { ...this.state.filter, ...filter };
    this.state.loading = true;
    this.state.error = null;
    this.state.focusTarget = null;
    view.render(this.getViewModel());

    const requestState = this.state;
    await this.simDelay();
    if (this.state !== requestState) return;
    try {
      const res = this.bedService.queryBeds(this.getSession(), this.state.filter);
      this.state.items = res.items;
      this.state.availableCount = res.availableCount;
      this.state.freshnessThresholdNote = res.freshnessThresholdNote;
      this.state.loading = false;
    } catch (err) {
      this.state.loading = false;
      this.state.error = err.message;
    }
    view.render(this.getViewModel());
  }

  openEditor(bedId, view) {
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    this.state.banner = null;
    try {
      const bed = this.bedService.getBedById(this.getSession(), bedId);
      this.state.selectedBed = { ...bed };
      this.state.editorOpen = true;
      this.state.focusTarget = 'editor';
    } catch (err) {
      this.state.banner = { type: 'error', text: err.message };
      this.state.focusTarget = null;
    }
    view.render(this.getViewModel());
  }

  cancelEditor(view) {
    const prevBedId = this.state.selectedBed ? this.state.selectedBed.bedId : null;
    this.state.editorOpen = false;
    this.state.selectedBed = null;
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    this.state.banner = { type: 'info', text: 'Bed status edit cancelled. Committed record and change history preserved.' };
    this.state.focusTarget = prevBedId ? { type: 'row', bedId: prevBedId } : null;
    view.render(this.getViewModel());
  }

  submitStatus(bedId, proposedStatus, evidenceNote, expectedVersion, view) {
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    try {
      const res = this.bedService.updateBedStatus(
        this.getSession(),
        bedId,
        proposedStatus,
        evidenceNote,
        expectedVersion
      );
      this.state.editorOpen = false;
      this.state.selectedBed = null;
      this.state.banner = res.isNoOp
        ? { type: 'info', text: `Bed ${bedId} remained ${res.updated.status} (no-op; no new transition recorded).` }
        : { type: 'success', text: `Bed ${bedId} updated to "${res.updated.status}" (v${res.updated.version}) and recorded in audit trail.` };
      const refreshed = this.bedService.queryBeds(this.getSession(), this.state.filter);
      this.state.items = refreshed.items;
      this.state.availableCount = refreshed.availableCount;
      this.state.focusTarget = { type: 'row', bedId };
    } catch (err) {
      if (err instanceof ConcurrencyError) {
        this.state.conflictRecord = err.latestRecord;
        this.state.selectedBed = { ...err.latestRecord };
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
      categories: ['ICU', 'Trauma', 'Observation', 'General', 'Isolation'],
      canEdit: this.policy.hasCapability(session, 'bed:update'),
      exposeInvalidTestOptions: Boolean(this.bedService.simConfig?.exposeInvalidTestOptions),
      session,
    };
  }
}
