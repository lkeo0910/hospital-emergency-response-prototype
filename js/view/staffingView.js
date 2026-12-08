/**
 * StaffingView renders F03 Staffing Levels (UC-05 & UC-06).
 * Missing staffing records explicitly display "Not recorded" rather than 0 (FR-19).
 */
import {
  escapeHtml,
  focusAndReveal,
  formatShortHospitalTime,
  renderBanner,
  renderStatusBadge,
} from './uiHelpers.js';

export class StaffingView {
  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f03-heading">
        <div class="panel-header">
          <div>
            <h2 id="f03-heading">F03: Staffing Levels (UC-05 / UC-06)</h2>
            <p class="subtitle">Operational counts by department, staff role, and shift · Missing counts display <strong>Not recorded</strong> instead of zero · All times ICT (UTC+7).</p>
          </div>
        </div>

        ${renderBanner(vm.banner)}

        <form id="staff-filter-form" class="filter-bar" aria-label="Staffing level filters">
          <div class="field">
            <label for="stf-dept-filter">Department</label>
            <select id="stf-dept-filter" name="departmentId">
              <option value="ALL"${vm.filter.departmentId === 'ALL' ? ' selected' : ''}>All permitted departments</option>
              ${vm.departments.map((d) => `<option value="${escapeHtml(d.id)}"${vm.filter.departmentId === d.id ? ' selected' : ''}>${escapeHtml(d.id)} - ${escapeHtml(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="stf-role-filter">Staff role</label>
            <select id="stf-role-filter" name="roleId">
              <option value="ALL"${vm.filter.roleId === 'ALL' ? ' selected' : ''}>All roles</option>
              ${vm.roles.map((r) => `<option value="${escapeHtml(r.id)}"${vm.filter.roleId === r.id ? ' selected' : ''}>${escapeHtml(r.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="stf-shift-filter">Shift</label>
            <select id="stf-shift-filter" name="shiftId">
              <option value="ALL"${vm.filter.shiftId === 'ALL' ? ' selected' : ''}>All shifts</option>
              ${vm.shifts.map((s) => `<option value="${escapeHtml(s.id)}"${vm.filter.shiftId === s.id ? ' selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="filter-actions">
            <button type="submit" class="btn btn-primary">Apply filters</button>
          </div>
        </form>

        ${!vm.canEdit ? '<div class="readonly-notice" role="note">To update staffing counts, switch to Staffing Coordinator or Hospital Administrator.</div>' : ''}

        ${this._renderBody(vm)}
      </section>
    `;
    this._bindEvents(vm);
    this._applyFocus(vm);
  }

  _renderBody(vm) {
    if (vm.loading) return `<div class="state-box state-loading" role="status">Loading staffing counts...</div>`;
    if (vm.error) {
      return `
        <div class="state-box state-error" role="alert">
          <p><strong>Staffing source unavailable:</strong> ${escapeHtml(vm.error)}</p>
          <button type="button" id="stf-retry-btn" class="btn btn-secondary">Retry</button>
        </div>
      `;
    }
    if (!vm.rows || vm.rows.length === 0) {
      return `
        <div class="state-box" role="status">
          <p>No matching staffing combinations found.</p>
          <button type="button" id="stf-clear-filters" class="btn btn-secondary">Clear filters</button>
        </div>
      `;
    }

    const editing = vm.editingSlot;
    let lastGroupKey = null;
    const rowsHtml = [];

    for (const r of vm.rows) {
      const groupKey = `${r.departmentId}::${r.shiftId}`;
      if (groupKey !== lastGroupKey) {
        lastGroupKey = groupKey;
        rowsHtml.push(`
          <tr class="group-header-row">
            <td colspan="5">${escapeHtml(r.departmentName)} (${escapeHtml(r.departmentId)}) - ${escapeHtml(r.shiftName)}</td>
          </tr>
        `);
      }

      const isEditingThis = Boolean(
        editing &&
        editing.departmentId === r.departmentId &&
        editing.roleId === r.roleId &&
        editing.shiftId === r.shiftId
      );
      const btnLabel = !vm.canEdit
        ? 'Attempt update'
        : r.record === null
          ? 'Record count'
          : 'Update count';

      rowsHtml.push(`
        <tr>
          <td>${escapeHtml(r.roleName)}</td>
          <td>${escapeHtml(r.shiftName)}</td>
          <td class="num-col">
            ${r.record
              ? `<strong>${r.record.availableCount}</strong>`
              : renderStatusBadge('Not recorded')}
          </td>
          <td>${r.record ? escapeHtml(formatShortHospitalTime(r.record.updatedAtUtc)) : '-'}</td>
          <td>
            <button type="button" class="btn btn-sm btn-secondary stf-edit-btn"
              data-dept="${escapeHtml(r.departmentId)}"
              data-role="${escapeHtml(r.roleId)}"
              data-shift="${escapeHtml(r.shiftId)}"
              aria-expanded="${isEditingThis}">
              ${btnLabel}
            </button>
          </td>
        </tr>
      `);

      if (isEditingThis) {
        rowsHtml.push(`
          <tr class="inline-panel-row" data-inline-for="${escapeHtml(`${r.departmentId}/${r.roleId}/${r.shiftId}`)}">
            <td colspan="5" class="inline-panel-cell">
              <div class="inline-panel">${this._renderEditor(vm)}</div>
            </td>
          </tr>
        `);
      }
    }

    return `
      <div class="table-wrap" role="region" aria-label="Staffing level table" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Role</th>
              <th>Shift</th>
              <th class="num-col">Available Count</th>
              <th>Last Updated (ICT)</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml.join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  _renderEditor(vm) {
    const slot = vm.editingSlot;
    const currentText = slot.record ? `${slot.record.availableCount} (v${slot.record.version})` : 'Not recorded (v0)';
    const expectedVersion = slot.record ? slot.record.version : 0;
    const inputVal = vm.draftCount !== null && vm.draftCount !== undefined
      ? vm.draftCount
      : (slot.record ? String(slot.record.availableCount) : '');
    const countInvalid = Boolean(vm.editorError);

    return `
      <div class="editor-card" role="region" aria-labelledby="stf-editor-heading">
        <div class="editor-header">
          <h3 id="stf-editor-heading">UC-06: Update Staffing Count - ${escapeHtml(slot.departmentId)} / ${escapeHtml(slot.roleId)} / ${escapeHtml(slot.shiftId)}</h3>
          <span class="meta-chip">Current: ${escapeHtml(currentText)}</span>
        </div>
        ${vm.editorError ? `<div class="alert alert-error" role="alert"><strong>Update rejected${vm.editorField ? ` (${escapeHtml(vm.editorField)})` : ''}:</strong> ${escapeHtml(vm.editorError)}</div>` : ''}
        ${vm.conflictRecord ? `<div class="alert alert-warning" role="status">Latest committed count loaded: <strong>${vm.conflictRecord.availableCount}</strong> (v${vm.conflictRecord.version}). Review before resubmitting.</div>` : ''}
        <form id="staff-editor-form" class="form-grid">
          <input type="hidden" name="expectedVersion" value="${expectedVersion}">
          <div class="field">
            <label for="stf-count-input">Available staff count (non-negative whole number)</label>
            <input id="stf-count-input" name="availableCount" type="text" inputmode="numeric" value="${escapeHtml(inputVal)}"${countInvalid ? ' aria-invalid="true"' : ''} placeholder="e.g., 8">
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Save staffing count</button>
            <button type="button" id="stf-cancel-btn" class="btn btn-ghost">Cancel</button>
          </div>
        </form>
      </div>
    `;
  }

  _bindEvents(vm) {
    const f = this.rootEl.querySelector('#staff-filter-form');
    if (f) {
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        this.controller.loadStaffing({
          departmentId: fd.get('departmentId'),
          roleId: fd.get('roleId'),
          shiftId: fd.get('shiftId'),
        }, this);
      });
    }
    const clearBtn = this.rootEl.querySelector('#stf-clear-filters');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => this.controller.loadStaffing({ departmentId: 'ALL', roleId: 'ALL', shiftId: 'ALL' }, this));
    }
    const retry = this.rootEl.querySelector('#stf-retry-btn');
    if (retry) retry.addEventListener('click', () => this.controller.loadStaffing(vm.filter, this));
    this.rootEl.querySelectorAll('.stf-edit-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.openEditor(b.dataset.dept, b.dataset.role, b.dataset.shift, this));
    });
    const ef = this.rootEl.querySelector('#staff-editor-form');
    if (ef) {
      ef.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(ef);
        this.controller.submitCount(
          vm.editingSlot.departmentId,
          vm.editingSlot.roleId,
          vm.editingSlot.shiftId,
          fd.get('availableCount'),
          fd.get('expectedVersion'),
          this
        );
      });
    }
    const cb = this.rootEl.querySelector('#stf-cancel-btn');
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
    if (target === 'editor' || target === 'editorError') {
      focusAndReveal(this.rootEl.querySelector('#stf-count-input'));
    } else if (target.type === 'row') {
      const btn = Array.from(this.rootEl.querySelectorAll('.stf-edit-btn')).find(
        (b) => b.dataset.dept === target.departmentId && b.dataset.role === target.roleId && b.dataset.shift === target.shiftId
      );
      focusAndReveal(btn);
    }
  }
}
