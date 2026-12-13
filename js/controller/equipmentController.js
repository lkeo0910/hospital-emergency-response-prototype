/**
 * EquipmentController handles UC-07 (View equipment availability) and UC-08 (Update equipment status).
 */
import { ConcurrencyError } from '../model/entities.js';

export class EquipmentController {
  constructor({ equipmentService, refRepo, policy, getSession, simDelay }) {
    this.equipmentService = equipmentService;
    this.refRepo = refRepo;
    this.policy = policy;
    this.getSession = getSession;
    this.simDelay = simDelay;
    this.resetScreen();
  }

  resetScreen() {
    this.state = {
      filter: { typeId: 'ALL', locationId: 'ALL', condition: 'ALL' },
      loading: false,
      error: null,
      items: [],
      selectedItem: null,
      editorOpen: false,
      editorError: null,
      editorField: null,
      conflictRecord: null,
      banner: null,
      focusTarget: null,
    };
  }

  async loadEquipment(filter = this.state.filter, view) {
    this.state.filter = { ...this.state.filter, ...filter };
    this.state.loading = true;
    this.state.error = null;
    this.state.focusTarget = null;
    view.render(this.getViewModel());

    const requestState = this.state;
    await this.simDelay();
    if (this.state !== requestState) return;
    try {
      const res = this.equipmentService.queryEquipment(this.getSession(), this.state.filter);
      this.state.items = res.items;
      this.state.loading = false;
    } catch (err) {
      this.state.loading = false;
      this.state.error = err.message;
    }
    view.render(this.getViewModel());
  }

  openEditor(equipmentId, view) {
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    this.state.banner = null;
    try {
      this.state.selectedItem = { ...this.equipmentService.getEquipmentById(this.getSession(), equipmentId) };
      this.state.editorOpen = true;
      this.state.focusTarget = 'editor';
    } catch (err) {
      this.state.banner = { type: 'error', text: err.message };
      this.state.focusTarget = null;
    }
    view.render(this.getViewModel());
  }

  cancelEditor(view) {
    const equipmentId = this.state.selectedItem ? this.state.selectedItem.equipmentId : null;
    this.state.editorOpen = false;
    this.state.selectedItem = null;
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    this.state.banner = { type: 'info', text: 'Equipment update cancelled. Committed state and change history preserved.' };
    this.state.focusTarget = equipmentId ? { type: 'row', equipmentId } : null;
    view.render(this.getViewModel());
  }

  submitUpdate(equipmentId, payload, expectedVersion, view) {
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    try {
      const res = this.equipmentService.updateEquipment(this.getSession(), equipmentId, payload, expectedVersion);
      this.state.editorOpen = false;
      this.state.selectedItem = null;
      this.state.banner = {
        type: 'success',
        text: `Equipment ${equipmentId} updated: ${res.updated.condition} / ${res.updated.availability} at ${res.updated.locationId} (v${res.updated.version}).`,
      };
      this.state.items = this.equipmentService.queryEquipment(this.getSession(), this.state.filter).items;
      this.state.focusTarget = { type: 'row', equipmentId };
    } catch (err) {
      if (err instanceof ConcurrencyError) {
        this.state.conflictRecord = err.latestRecord;
        this.state.selectedItem = { ...err.latestRecord };
      }
      this.state.editorError = err.message;
      this.state.editorField = err.field || null;
      this.state.focusTarget = 'editorError';
    }
    view.render(this.getViewModel());
  }

  getViewModel() {
    const session = this.getSession();
    return {
      ...this.state,
      types: this.refRepo.findByCategory('EquipmentType').filter((t) => t.active),
      locations: this.refRepo.findByCategory('Location').filter((l) => l.active),
      canEdit: this.policy.hasCapability(session, 'equipment:update'),
      exposeInvalidTestOptions: Boolean(this.equipmentService.simConfig?.exposeInvalidTestOptions),
      session,
    };
  }
}
