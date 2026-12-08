/**
 * EquipmentView renders F04 Critical Equipment (UC-07 & UC-08).
 * Keeps condition and availability as distinct fields (Section 3.4.5).
 */
import { EquipmentAvailability, EquipmentCondition } from '../model/entities.js';
import {
  escapeHtml,
  focusAndReveal,
  formatShortHospitalTime,
  renderBanner,
  renderStatusBadge,
} from './uiHelpers.js';

export class EquipmentView {
  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    const typeMap = new Map(vm.types.map((t) => [t.id, t]));
    const locMap = new Map(vm.locations.map((l) => [l.id, l]));

    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f04-heading">
        <div class="panel-header">
          <div>
            <h2 id="f04-heading">F04: Critical Equipment (UC-07 / UC-08)</h2>
            <p class="subtitle">Condition and Availability are tracked separately · Only <strong>Operational</strong> items may be Available or In use · Viewing creates no reservations · All times ICT (UTC+7).</p>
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

        ${!vm.canEdit ? '<div class="readonly-notice" role="note">To update equipment status, switch to Equipment Coordinator or Hospital Administrator.</div>' : ''}

        ${this._renderBody(vm, typeMap, locMap)}
      </section>
    `;
    this._bindEvents(vm);
    this._applyFocus(vm);
  }

  _renderBody(vm, typeMap, locMap) {
    if (vm.loading) return `<div class="state-box state-loading" role="status">Loading equipment records...</div>`;
    if (vm.error) {
      return `
        <div class="state-box state-error" role="alert">
          <p><strong>Equipment source unavailable:</strong> ${escapeHtml(vm.error)}</p>
          <button type="button" id="eq-retry-btn" class="btn btn-secondary">Retry</button>
        </div>
      `;
    }
    if (!vm.items || vm.items.length === 0) {
      return `
        <div class="state-box" role="status">
          <p><strong>No matching equipment found</strong> (no reservation created).</p>
          <button type="button" id="eq-clear-filters" class="btn btn-secondary">Clear filters</button>
        </div>
      `;
    }

    const activeId = vm.editorOpen && vm.selectedItem ? vm.selectedItem.equipmentId : null;

    return `
      <div class="table-wrap" role="region" aria-label="Critical equipment list" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Item ID</th>
              <th class="equip-col-secondary">Type</th>
              <th class="equip-col-secondary">Location</th>
              <th>Operational Condition</th>
              <th>Availability</th>
              <th class="equip-col-secondary">Updated (ICT)</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${vm.items.map((e) => {
              const typeObj = typeMap.get(e.typeId);
              const locObj = locMap.get(e.locationId);
              const inlineRow = activeId === e.equipmentId
                ? `
                  <tr class="inline-panel-row" data-inline-for="${escapeHtml(e.equipmentId)}">
                    <td colspan="7" class="inline-panel-cell">
                      <div class="inline-panel">${this._renderEditor(vm, typeMap, locMap)}</div>
                    </td>
                  </tr>
                `
                : '';

              return `
                <tr>
                  <td><strong>${escapeHtml(e.equipmentId)}</strong></td>
                  <td class="equip-col-secondary">
                    ${escapeHtml(typeObj ? typeObj.name : e.typeId)}
                    <span class="code-muted">(${escapeHtml(e.typeId)})</span>
                  </td>
                  <td class="equip-col-secondary">
                    ${escapeHtml(locObj ? locObj.name : e.locationId)}
                    <span class="code-muted">(${escapeHtml(e.locationId)})</span>
                  </td>
                  <td>${renderStatusBadge(e.condition, 'badge-col-condition')}</td>
                  <td>${renderStatusBadge(e.availability, 'badge-col-availability')}</td>
                  <td class="equip-col-secondary">${escapeHtml(formatShortHospitalTime(e.updatedAtUtc))}</td>
                  <td>
                    <button type="button" class="btn btn-sm btn-secondary eq-edit-btn" data-eq-id="${escapeHtml(e.equipmentId)}" aria-expanded="${activeId === e.equipmentId}">
                      ${vm.canEdit ? 'Details / Edit' : 'Attempt update'}
                    </button>
                  </td>
                </tr>
                ${inlineRow}
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  _renderEditor(vm, typeMap, locMap) {
    const e = vm.selectedItem;
    const typeObj = typeMap.get(e.typeId);
    const locObj = locMap.get(e.locationId);
    const invLoc = Boolean(vm.editorError && vm.editorField === 'locationId');
    const invCond = Boolean(vm.editorError && vm.editorField === 'condition');
    const invAvail = Boolean(vm.editorError && vm.editorField === 'availability');
    const invReason = Boolean(vm.editorError && vm.editorField === 'reason');

    return `
      <div class="editor-card" role="region" aria-labelledby="eq-editor-heading">
        <div class="editor-header">
          <h3 id="eq-editor-heading">UC-08: Equipment Details &amp; Update - ${escapeHtml(e.equipmentId)} (${escapeHtml(typeObj ? typeObj.name : e.typeId)})</h3>
          <span class="meta-chip">Current: ${escapeHtml(e.condition)} / ${escapeHtml(e.availability)} · v${e.version}</span>
        </div>
        <dl class="kv-grid">
          <div><dt>Equipment Type</dt><dd>${escapeHtml(typeObj ? typeObj.name : e.typeId)} <span class="code-muted">(${escapeHtml(e.typeId)})</span></dd></div>
          <div><dt>Current Location</dt><dd>${escapeHtml(locObj ? locObj.name : e.locationId)} <span class="code-muted">(${escapeHtml(e.locationId)})</span></dd></div>
          <div><dt>Last Updated (ICT)</dt><dd>${escapeHtml(formatShortHospitalTime(e.updatedAtUtc))} · by ${escapeHtml(e.updatedBy || 'system')}</dd></div>
          <div><dt>Recorded Note / Reason</dt><dd>${escapeHtml(e.reason || 'None recorded')}</dd></div>
        </dl>
        <p class="helper-text">Proposed rules (Section 3.4.5): Out of service cannot transition directly to Operational; Fault reported/Under maintenance/Out of service must remain Unavailable.</p>
        ${vm.editorError ? `<div class="alert alert-error" role="alert"><strong>Update rejected${vm.editorField ? ` (${escapeHtml(vm.editorField)})` : ''}:</strong> ${escapeHtml(vm.editorError)}</div>` : ''}
        ${vm.conflictRecord ? `<div class="alert alert-warning" role="status">Latest committed item loaded: <strong>${escapeHtml(vm.conflictRecord.condition)} / ${escapeHtml(vm.conflictRecord.availability)}</strong> (v${vm.conflictRecord.version}). Review before resubmitting.</div>` : ''}
        <form id="equip-editor-form" class="form-grid">
          <input type="hidden" name="expectedVersion" value="${e.version}">
          <div class="field">
            <label for="eq-location">Location</label>
            <select id="eq-location" name="locationId"${invLoc ? ' aria-invalid="true"' : ''}>
              ${vm.locations.map((l) => `<option value="${escapeHtml(l.id)}"${e.locationId === l.id ? ' selected' : ''}>${escapeHtml(l.name)} (${escapeHtml(l.id)})</option>`).join('')}
              ${vm.exposeInvalidTestOptions ? '<option value="LOC-UNKNOWN">LOC-UNKNOWN (Invalid test location)</option>' : ''}
            </select>
          </div>
          <div class="field">
            <label for="eq-condition">Operational condition</label>
            <select id="eq-condition" name="condition"${invCond ? ' aria-invalid="true"' : ''}>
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
            <select id="eq-availability" name="availability"${invAvail ? ' aria-invalid="true"' : ''}>
              ${Object.values(EquipmentAvailability).map((a) => `<option value="${escapeHtml(a)}"${e.availability === a ? ' selected' : ''}>${escapeHtml(a)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="eq-reason">Clearance / reason note</label>
            <input id="eq-reason" name="reason" type="text" value="${escapeHtml(e.reason)}"${invReason ? ' aria-invalid="true"' : ''} placeholder="Required for clearance or Out of service">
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
    const clearBtn = this.rootEl.querySelector('#eq-clear-filters');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => this.controller.loadEquipment({ typeId: 'ALL', locationId: 'ALL', condition: 'ALL' }, this));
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
    if (ef) {
      ef.closest('.inline-panel')?.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          this.controller.cancelEditor(this);
        }
      });
    }
  }

  _applyFocus(vm) {
    const target = vm.focusTarget;
    if (!target) return;
    this.controller.state.focusTarget = null;
    if (target === 'editor') {
      focusAndReveal(this.rootEl.querySelector('#eq-location'));
    } else if (target === 'editorError') {
      const fieldMap = {
        locationId: '#eq-location',
        condition: '#eq-condition',
        availability: '#eq-availability',
        reason: '#eq-reason',
      };
      focusAndReveal(this.rootEl.querySelector(fieldMap[vm.editorField] || '#eq-location'));
    } else if (target.type === 'row' && target.equipmentId) {
      const btn = Array.from(this.rootEl.querySelectorAll('.eq-edit-btn')).find((b) => b.dataset.eqId === target.equipmentId);
      focusAndReveal(btn);
    }
  }
}
