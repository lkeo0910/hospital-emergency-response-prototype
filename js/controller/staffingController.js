/**
 * StaffingController handles UC-05 (View staffing levels) and UC-06 (Update staffing levels).
 */
import { ConcurrencyError } from '../model/entities.js';

export class StaffingController {
  constructor({ staffingService, refRepo, policy, getSession, simDelay }) {
    this.staffingService = staffingService;
    this.refRepo = refRepo;
    this.policy = policy;
    this.getSession = getSession;
    this.simDelay = simDelay;
    this.state = {
      filter: { departmentId: 'ALL', roleId: 'ALL', shiftId: 'ALL' },
      loading: false,
      error: null,
      rows: [],
      editingSlot: null,
      editorError: null,
      editorField: null,
      conflictRecord: null,
      banner: null,
    };
  }

  async loadStaffing(filter = this.state.filter, view) {
    this.state.filter = { ...this.state.filter, ...filter };
    this.state.loading = true;
    this.state.error = null;
    view.render(this.getViewModel());

    await this.simDelay();
    try {
      const res = this.staffingService.queryStaffing(this.getSession(), this.state.filter);
      this.state.rows = res.rows;
      this.state.loading = false;
    } catch (err) {
      this.state.loading = false;
      this.state.error = err.message;
    }
    view.render(this.getViewModel());
  }

  openEditor(departmentId, roleId, shiftId, view) {
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    this.state.banner = null;
    const match = this.state.rows.find(
      (r) => r.departmentId === departmentId && r.roleId === roleId && r.shiftId === shiftId
    );
    this.state.editingSlot = match ? { ...match } : { departmentId, roleId, shiftId, record: null };
    view.render(this.getViewModel());
  }

  cancelEditor(view) {
    this.state.editingSlot = null;
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    this.state.banner = { type: 'info', text: 'Staffing count edit cancelled. Existing count and audit history preserved.' };
    view.render(this.getViewModel());
  }

  submitCount(departmentId, roleId, shiftId, rawCount, expectedVersion, view) {
    this.state.editorError = null;
    this.state.editorField = null;
    this.state.conflictRecord = null;
    try {
      const res = this.staffingService.updateStaffingCount(
        this.getSession(),
        departmentId,
        roleId,
        shiftId,
        rawCount,
        expectedVersion
      );
      this.state.editingSlot = null;
      this.state.banner = {
        type: 'success',
        text: `Staffing count for ${departmentId} / ${roleId} / ${shiftId} saved as ${res.updated.availableCount} (v${res.updated.version}).`,
      };
      this.state.rows = this.staffingService.queryStaffing(this.getSession(), this.state.filter).rows;
    } catch (err) {
      if (err instanceof ConcurrencyError) {
        this.state.conflictRecord = err.latestRecord;
        if (this.state.editingSlot) {
          this.state.editingSlot.record = err.latestRecord ? { ...err.latestRecord } : null;
        }
      }
      this.state.editorError = err.message;
      this.state.editorField = err.field || null;
    }
    view.render(this.getViewModel());
  }

  getViewModel() {
    const session = this.getSession();
    return {
      ...this.state,
      departments: this.refRepo.findByCategory('Department').filter((d) => d.active && this.policy.isDepartmentPermitted(session, d.id)),
      roles: this.refRepo.findByCategory('StaffRole').filter((r) => r.active),
      shifts: this.refRepo.findByCategory('Shift').filter((s) => s.active),
      canEdit: this.policy.hasCapability(session, 'staffing:update'),
      session,
    };
  }
}
