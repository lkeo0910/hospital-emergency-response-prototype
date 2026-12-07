/**
 * Repository classes abstracting lookup and persistence operations from application services.
 */
import { Bed, Equipment, HospitalStay, ReferenceItem, StaffingLevel } from './entities.js';

export class BedRepository {
  constructor(store) {
    this.store = store;
  }

  findAll(state = this.store) {
    return state.beds.map((b) => new Bed(b));
  }

  findById(bedId, state = this.store) {
    const raw = state.beds.find((b) => b.bedId === bedId);
    return raw ? new Bed(raw) : null;
  }

  save(bed, state = this.store) {
    const idx = state.beds.findIndex((b) => b.bedId === bed.bedId);
    if (idx >= 0) state.beds[idx] = { ...bed };
    else state.beds.push({ ...bed });
  }
}

export class DischargeRepository {
  constructor(store) {
    this.store = store;
  }

  findAll(state = this.store) {
    return state.stays.map((s) => new HospitalStay(s));
  }

  findById(stayId, state = this.store) {
    const raw = state.stays.find((s) => s.stayId === stayId);
    return raw ? new HospitalStay(raw) : null;
  }

  save(stay, state = this.store) {
    const idx = state.stays.findIndex((s) => s.stayId === stay.stayId);
    if (idx >= 0) state.stays[idx] = { ...stay };
    else state.stays.push({ ...stay });
  }
}

export class StaffingRepository {
  constructor(store) {
    this.store = store;
  }

  findAll(state = this.store) {
    return state.staffing.map((s) => new StaffingLevel(s));
  }

  findBySlot(departmentId, roleId, shiftId, state = this.store) {
    const raw = state.staffing.find(
      (s) => s.departmentId === departmentId && s.roleId === roleId && s.shiftId === shiftId
    );
    return raw ? new StaffingLevel(raw) : null;
  }

  save(level, state = this.store) {
    const idx = state.staffing.findIndex(
      (s) => s.departmentId === level.departmentId && s.roleId === level.roleId && s.shiftId === level.shiftId
    );
    if (idx >= 0) state.staffing[idx] = { ...level };
    else state.staffing.push({ ...level });
  }
}

export class EquipmentRepository {
  constructor(store) {
    this.store = store;
  }

  findAll(state = this.store) {
    return state.equipment.map((e) => new Equipment(e));
  }

  findById(equipmentId, state = this.store) {
    const raw = state.equipment.find((e) => e.equipmentId === equipmentId);
    return raw ? new Equipment(raw) : null;
  }

  save(item, state = this.store) {
    const idx = state.equipment.findIndex((e) => e.equipmentId === item.equipmentId);
    if (idx >= 0) state.equipment[idx] = { ...item };
    else state.equipment.push({ ...item });
  }
}

export class ReferenceRepository {
  constructor(store) {
    this.store = store;
  }

  findByCategory(category, state = this.store) {
    return state.references.filter((r) => r.category === category).map((r) => new ReferenceItem(r));
  }

  findById(category, id, state = this.store) {
    const raw = state.references.find((r) => r.category === category && r.id === id);
    return raw ? new ReferenceItem(raw) : null;
  }

  save(item, state = this.store) {
    const idx = state.references.findIndex((r) => r.category === item.category && r.id === item.id);
    if (idx >= 0) state.references[idx] = { ...item };
    else state.references.push({ ...item });
  }
}

export class ReportingRepository {
  constructor(store) {
    this.store = store;
  }

  getSavedView(ownerId, state = this.store) {
    return state.savedViews[ownerId] ? structuredClone(state.savedViews[ownerId]) : null;
  }

  saveView(view, state = this.store) {
    state.savedViews[view.ownerId] = structuredClone(view);
  }
}

export class SyncRepository {
  constructor(store) {
    this.store = store;
  }

  getConnections() {
    return [...this.store.syncConnections];
  }

  getFieldOwnershipRules() {
    return [...this.store.fieldOwnershipRules];
  }

  hasAppliedEventKey(eventKey, state = this.store) {
    return state.appliedEventKeys.includes(eventKey);
  }

  markEventApplied(eventKey, state = this.store) {
    if (!state.appliedEventKeys.includes(eventKey)) {
      state.appliedEventKeys.push(eventKey);
    }
  }

  addRejectedEvent(eventRecord, state = this.store) {
    state.rejectedEvents.unshift(eventRecord);
  }

  addConflict(conflictRecord, state = this.store) {
    state.syncConflicts.unshift(conflictRecord);
  }

  saveRunSummary(summary, state = this.store) {
    state.syncSummaries.unshift(summary);
  }
}
