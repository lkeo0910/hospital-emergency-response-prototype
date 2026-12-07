/**
 * EquipmentView renders F04 Critical Equipment (UC-07 & UC-08).
 * Keeps condition and availability as distinct fields (Section 3.4.5).
 */
import { EquipmentAvailability, EquipmentCondition } from '../model/entities.js';
import { escapeHtml, formatHospitalTime, renderBanner, renderStatusBadge } from './uiHelpers.js';

export class EquipmentView {
  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f04-heading">
        <div class="panel-header">
          <div>
            <h2 id="f04-heading">F04: Critical Equipment (UC-07 / UC-08)</h2>
            <p class="subtitle">Condition and Availability are tracked separately · Only <strong>Operational</strong> items may be Available or In use · Viewing creates no reservations.</p>
          </div>
        </div>

        ${renderBanner(vm.banner)}

        <form id="equip-filter-form" class="filter-bar" aria-label="Equipment filters">
          <div class="field">
            <label for="eq-type-filter">Equipment type</label>
            <select id="eq-type-filter" name="typeId">
              <option value="ALL"${vm.filter.typeId === 'ALL' ? ' selected' : ''}>All types</option>
              ${vm.types.map((t) => `<option value="${escapeHtml(t.id)}"${vm.filter.typeId === t.id ? ' selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="eq-loc-filter">Location</label>
            <select id="eq-loc-filter" name="locationId">
              <option value="ALL"${vm.filter.locationId === 'ALL' ? ' selected' : ''}>All locations</option>
              ${vm.locations.map((l) => `<option value="${escapeHtml(l.id)}"${vm.filter.locationId === l.id ? ' selected' : ''}>${escapeHtml(l.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="eq-cond-filter">Condition</label>
            <select id="eq-cond-filter" name="condition">
              <option value="ALL"${vm.filter.condition === 'ALL' ? ' selected' : ''}>All conditions</option>
              ${Object.values(EquipmentCondition).map((c) => `<option value="${escapeHtml(c)}"${vm.filter.condition === c ? ' selected' : ''}>${escapeHtml(c)}</option>`).join('')}
            </select>
          </div>
          <div class="filter-actions">
            <button type="submit" class="btn btn-primary">Apply filters</button>
          </div>
        </form>

        ${this._renderBody(vm)}
        ${vm.editorOpen && vm.selectedItem ? this._renderEditor(vm) : ''}
      </section>
    `;
    this._bindEvents(vm);
  }

  _renderBody(vm) {
    if (vm.loading) return `<div class="state-box" role="status">Loading equipment records...</div>`;
    if (vm.error) {
      return `
        <div class="state-box state-error" role="alert">
          <p><strong>Equipment source unavailable:</strong> ${escapeHtml(vm.error)}</p>
          <button type="button" id="eq-retry-btn" class="btn btn-secondary">Retry</button>
        </div>
      `;
    }
    if (!vm.items || vm.items.length === 0) {
      return `<div class="state-box" role="status"><p><strong>No matching equipment found</strong> (no reservation created).</p></div>`;
    }
    return `
      <div class="table-wrap" role="region" aria-label="Critical equipment list" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Item ID</th>
              <th>Type</th>
              <th>Location</th>
              <th>Operational Condition</th>
              <th>Availability</th>
              <th>Updated</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${vm.items.map((e) => `
              <tr>
                <td><strong>${escapeHtml(e.equipmentId)}</strong></td>
                <td>${escapeHtml(e.typeId)}</td>
                <td>${escapeHtml(e.locationId)}</td>
                <td>${renderStatusBadge(e.condition)}</td>
                <td>${renderStatusBadge(e.availability)}</td>
                <td>${escapeHtml(formatHospitalTime(e.updatedAtUtc))}</td>
                <td>
                  <button type="button" class="btn btn-sm btn-secondary eq-edit-btn" data-eq-id="${escapeHtml(e.equipmentId)}">
                    ${vm.canEdit ? 'Update' : 'Attempt update'}
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  _renderEditor(vm) {
    const e = vm.selectedItem;
    return `
      <div class="editor-card" role="region" aria-labelledby="eq-editor-heading">
        <div class="editor-header">
          <h3 id="eq-editor-heading">UC-08: Update Equipment - ${escapeHtml(e.equipmentId)} (${escapeHtml(e.typeId)})</h3>
          <span class="meta-chip">Current: ${escapeHtml(e.condition)} / ${escapeHtml(e.availability)} · v${e.version}</span>
        </div>
        <p class="helper-text">Proposed rules (Section 3.4.5): Out of service cannot transition directly to Operational; Fault reported/Under maintenance/Out of service must remain Unavailable.</p>
        ${vm.editorError ? `<div class="alert alert-error" role="alert"><strong>Update rejected${vm.editorField ? ` (${escapeHtml(vm.editorField)})` : ''}:</strong> ${escapeHtml(vm.editorError)}</div>` : ''}
        ${vm.conflictRecord ? `<div class="alert alert-warning" role="status">Latest committed item loaded: <strong>${escapeHtml(vm.conflictRecord.condition)} / ${escapeHtml(vm.conflictRecord.availability)}</strong> (v${vm.conflictRecord.version}). Review before resubmitting.</div>` : ''}
        <form id="equip-editor-form" class="form-grid">
          <input type="hidden" name="expectedVersion" value="${e.version}">
          <div class="field">
            <label for="eq-location">Location</label>
            <select id="eq-location" name="locationId">
              ${vm.locations.map((l) => `<option value="${escapeHtml(l.id)}"${e.locationId === l.id ? ' selected' : ''}>${escapeHtml(l.id)} - ${escapeHtml(l.name)}</option>`).join('')}
              <option value="LOC-UNKNOWN">LOC-UNKNOWN (Invalid test location)</option>
            </select>
          </div>
          <div class="field">
            <label for="eq-condition">Operational condition</label>
            <select id="eq-condition" name="condition">
              ${[
                EquipmentCondition.OPERATIONAL,
                EquipmentCondition.FAULT_REPORTED,
                EquipmentCondition.UNDER_MAINTENANCE,
                EquipmentCondition.OUT_OF_SERVICE,
                EquipmentCondition.UNKNOWN,
              ].map((c) => `<option value="${escapeHtml(c)}"${e.condition === c ? ' selected' : ''}>${escapeHtml(c)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="eq-availability">Availability</label>
            <select id="eq-availability" name="availability">
              ${Object.values(EquipmentAvailability).map((a) => `<option value="${escapeHtml(a)}"${e.availability === a ? ' selected' : ''}>${escapeHtml(a)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="eq-reason">Clearance / reason note</label>
            <input id="eq-reason" name="reason" type="text" value="${escapeHtml(e.reason)}" placeholder="Required for clearance or Out of service">
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Save equipment update</button>
            <button type="button" id="eq-cancel-btn" class="btn btn-ghost">Cancel</button>
          </div>
        </form>
      </div>
    `;
  }

  _bindEvents(vm) {
    const f = this.rootEl.querySelector('#equip-filter-form');
    if (f) {
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        this.controller.loadEquipment({
          typeId: fd.get('typeId'),
          locationId: fd.get('locationId'),
          condition: fd.get('condition'),
        }, this);
      });
    }
    const retry = this.rootEl.querySelector('#eq-retry-btn');
    if (retry) retry.addEventListener('click', () => this.controller.loadEquipment(vm.filter, this));
    this.rootEl.querySelectorAll('.eq-edit-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.openEditor(b.dataset.eqId, this));
    });
    const ef = this.rootEl.querySelector('#equip-editor-form');
    if (ef) {
      ef.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(ef);
        this.controller.submitUpdate(
          vm.selectedItem.equipmentId,
          {
            locationId: fd.get('locationId'),
            condition: fd.get('condition'),
            availability: fd.get('availability'),
            reason: fd.get('reason'),
          },
          fd.get('expectedVersion'),
          this
        );
      });
    }
    const cb = this.rootEl.querySelector('#eq-cancel-btn');
    if (cb) cb.addEventListener('click', () => this.controller.cancelEditor(this));
  }
}
