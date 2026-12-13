/**
 * DischargeView renders F02 Discharge Information (UC-03 & UC-04).
 */
import { DischargeStatus } from '../model/entities.js';
import {
  escapeHtml,
  focusAndReveal,
  formatShortHospitalTime,
  localInputToUtcIso,
  renderBanner,
  renderStatusBadge,
  toLocalDateTimeInputValue,
} from './uiHelpers.js';

export class DischargeView {
  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f02-heading">
        <div class="panel-header">
          <div>
            <h2 id="f02-heading">F02: Discharge Information (UC-03 / UC-04)</h2>
            <p class="subtitle">Minimal stay coordination record (not an EHR) · All times ICT (UTC+7) · Completing discharge does <strong>not</strong> make the linked bed Ready.</p>
          </div>
        </div>

        ${renderBanner(vm.banner)}

        <form id="discharge-filter-form" class="filter-bar" aria-label="Discharge record filters">
          <div class="field">
            <label for="dis-ward-filter">Ward</label>
            <select id="dis-ward-filter" name="wardId">
              <option value="ALL"${vm.filter.wardId === 'ALL' ? ' selected' : ''}>All permitted wards</option>
              ${vm.wards.map((w) => `<option value="${escapeHtml(w.id)}"${vm.filter.wardId === w.id ? ' selected' : ''}>${escapeHtml(w.id)} - ${escapeHtml(w.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="dis-period-filter">Reporting period</label>
            <select id="dis-period-filter" name="period">
              <option value="ALL"${vm.filter.period === 'ALL' ? ' selected' : ''}>All periods</option>
              <option value="today"${vm.filter.period === 'today' ? ' selected' : ''}>Today (since 00:00 ICT)</option>
              <option value="last-24h"${vm.filter.period === 'last-24h' ? ' selected' : ''}>Last 24 hours</option>
              <option value="next-6h"${vm.filter.period === 'next-6h' ? ' selected' : ''}>Next 6 hours</option>
              <option value="empty-window"${vm.filter.period === 'empty-window' ? ' selected' : ''}>Empty period (test no matches)</option>
            </select>
          </div>
          <div class="filter-actions">
            <button type="submit" class="btn btn-primary">Apply filters</button>
          </div>
        </form>

        ${this._renderBody(vm)}
      </section>
    `;
    this._bindEvents(vm);
    this._applyFocus(vm);
  }

  _renderBody(vm) {
    if (vm.loading) return `<div class="state-box state-loading" role="status">Loading permitted discharge records...</div>`;
    if (vm.error) {
      return `
        <div class="state-box state-error" role="alert">
          <p><strong>Discharge service unavailable:</strong> ${escapeHtml(vm.error)}</p>
          <button type="button" id="dis-retry-btn" class="btn btn-secondary">Retry</button>
        </div>
      `;
    }
    if (!vm.items || vm.items.length === 0) {
      return `
        <div class="state-box" role="status">
          <p><strong>No matching discharge records</strong> for the selected ward and period (no false zero-discharge count).</p>
          <button type="button" id="dis-clear-filters" class="btn btn-secondary">Clear filters</button>
        </div>
      `;
    }

    const activeStayId = vm.inspectedStay ? vm.inspectedStay.stayId : null;

    return `
      <div class="table-wrap" role="region" aria-label="Discharge records" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Stay ID</th>
              <th>Ward / Bed</th>
              <th>Status</th>
              <th>Admission (Read-Only, ICT)</th>
              <th>Planned Discharge (ICT)</th>
              <th>Actual Departure (ICT)</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${vm.items.map((s) => {
              const isOpen = activeStayId === s.stayId;
              const inlineRow = isOpen
                ? `
                  <tr class="inline-panel-row" data-inline-for="${escapeHtml(s.stayId)}">
                    <td colspan="7" class="inline-panel-cell">
                      <div class="inline-panel">
                        ${vm.editorOpen ? this._renderEditor(vm) : this._renderDetail(vm)}
                      </div>
                    </td>
                  </tr>
                `
                : '';

              return `
                <tr>
                  <td><strong>${escapeHtml(s.stayId)}</strong></td>
                  <td>${escapeHtml(s.wardId)} / ${escapeHtml(s.bedId)}</td>
                  <td>${renderStatusBadge(s.dischargeStatus, 'badge-col-discharge')}</td>
                  <td>${escapeHtml(formatShortHospitalTime(s.admissionAtUtc))}</td>
                  <td>${s.plannedAtUtc ? escapeHtml(formatShortHospitalTime(s.plannedAtUtc)) : '-'}</td>
                  <td>${s.actualAtUtc ? escapeHtml(formatShortHospitalTime(s.actualAtUtc)) : '-'}</td>
                  <td class="btn-group">
                    <button type="button" class="btn btn-sm btn-ghost dis-view-btn" data-stay-id="${escapeHtml(s.stayId)}" aria-expanded="${isOpen && !vm.editorOpen}">Details</button>
                    <button type="button" class="btn btn-sm btn-secondary dis-edit-btn" data-stay-id="${escapeHtml(s.stayId)}" aria-expanded="${isOpen && vm.editorOpen}">${vm.canEdit ? 'Edit' : 'Attempt edit'}</button>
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

  _renderDetail(vm) {
    const s = vm.inspectedStay;
    return `
      <div class="detail-card" role="region" aria-labelledby="stay-detail-heading">
        <div class="editor-header">
          <h3 id="stay-detail-heading" tabindex="-1">Stay Details - ${escapeHtml(s.stayId)}</h3>
          <div class="btn-group">
            ${vm.canEdit ? `<button type="button" id="dis-detail-edit-btn" class="btn btn-sm btn-primary">Edit stay</button>` : ''}
            <button type="button" id="dis-detail-close-btn" class="btn btn-sm btn-ghost">Close</button>
          </div>
        </div>
        <dl class="kv-grid">
          <div><dt>Ward &amp; Linked Bed</dt><dd>${escapeHtml(s.wardId)} / ${escapeHtml(s.bedId)}</dd></div>
          <div><dt>Discharge Status</dt><dd>${renderStatusBadge(s.dischargeStatus, 'badge-col-discharge')}</dd></div>
          <div><dt>Admission Time (ADT read-only, ICT)</dt><dd>${escapeHtml(formatShortHospitalTime(s.admissionAtUtc))}</dd></div>
          <div><dt>Planned Discharge (ICT)</dt><dd>${s.plannedAtUtc ? escapeHtml(formatShortHospitalTime(s.plannedAtUtc)) : 'Not set'}</dd></div>
          <div><dt>Actual Departure (ICT)</dt><dd>${s.actualAtUtc ? escapeHtml(formatShortHospitalTime(s.actualAtUtc)) : 'Not departed'}</dd></div>
          <div class="stay-update"><dt>Version / Last Updated (ICT)</dt><dd>v${s.version} · ${escapeHtml(formatShortHospitalTime(s.updatedAtUtc))} by ${escapeHtml(s.updatedBy)}</dd></div>
        </dl>
      </div>
    `;
  }

  _renderEditor(vm) {
    const s = vm.inspectedStay;
    const draft = vm.editorDraft;
    const selectedStatus = draft ? draft.nextStatus : s.dischargeStatus;
    const plannedVal = draft ? toLocalDateTimeInputValue(draft.plannedAtUtc) : toLocalDateTimeInputValue(s.plannedAtUtc);
    const actualVal = draft ? toLocalDateTimeInputValue(draft.actualAtUtc) : toLocalDateTimeInputValue(s.actualAtUtc);
    const cancelVal = draft ? (draft.cancelReason || '') : (s.cancelReason || '');
    const showActual = selectedStatus === DischargeStatus.DISCHARGED;
    const showCancel = selectedStatus === DischargeStatus.CANCELLED;

    const invStatus = Boolean(vm.editorError && vm.editorField === 'dischargeStatus');
    const invPlanned = Boolean(vm.editorError && vm.editorField === 'plannedAt');
    const invActual = Boolean(vm.editorError && vm.editorField === 'actualAt');
    const invCancel = Boolean(vm.editorError && vm.editorField === 'cancelReason');

    return `
      <div class="editor-card" role="region" aria-labelledby="dis-editor-heading">
        <div class="editor-header">
          <h3 id="dis-editor-heading">UC-04: Update Discharge - ${escapeHtml(s.stayId)} (${escapeHtml(s.wardId)})</h3>
          <span class="meta-chip">Current: ${escapeHtml(s.dischargeStatus)} · v${s.version}</span>
        </div>
        <p class="helper-text">Read-only Admission: <strong>${escapeHtml(formatShortHospitalTime(s.admissionAtUtc))}</strong> (ICT). Overdue planned times remain valid; actual departure requires Discharged status and must be between admission and current time.</p>
        ${vm.editorError ? `<div class="alert alert-error" role="alert"><strong>Update rejected${vm.editorField ? ` (${escapeHtml(vm.editorField)})` : ''}:</strong> ${escapeHtml(vm.editorError)}</div>` : ''}
        ${vm.conflictRecord ? `<div class="alert alert-warning" role="status">Latest committed stay loaded: <strong>${escapeHtml(vm.conflictRecord.dischargeStatus)}</strong> (v${vm.conflictRecord.version}). Review before resubmitting.</div>` : ''}
        <form id="discharge-editor-form" class="form-grid">
          <input type="hidden" name="expectedVersion" value="${s.version}">
          <div class="field">
            <label for="dis-next-status">Discharge status</label>
            <select id="dis-next-status" name="nextStatus"${invStatus ? ' aria-invalid="true"' : ''}>
              ${Object.values(DischargeStatus).map((st) => `<option value="${escapeHtml(st)}"${selectedStatus === st ? ' selected' : ''}>${escapeHtml(st)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="dis-planned-at">Planned discharge (Local ICT)</label>
            <input id="dis-planned-at" name="plannedAtLocal" type="datetime-local" value="${escapeHtml(plannedVal)}"${invPlanned ? ' aria-invalid="true"' : ''}>
          </div>
          <div id="dis-actual-at-group" class="field${showActual ? '' : ' hidden'}">
            <label for="dis-actual-at">Actual departure (Required if Discharged)</label>
            <input id="dis-actual-at" name="actualAtLocal" type="datetime-local" value="${escapeHtml(actualVal)}"${invActual ? ' aria-invalid="true"' : ''}>
          </div>
          <div id="dis-cancel-reason-group" class="field${showCancel ? '' : ' hidden'}">
            <label for="dis-cancel-reason">Cancellation reason (Required if Cancelled)</label>
            <input id="dis-cancel-reason" name="cancelReason" type="text" value="${escapeHtml(cancelVal)}"${invCancel ? ' aria-invalid="true"' : ''} placeholder="Reason if cancelling discharge">
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Save discharge update</button>
            <button type="button" id="dis-cancel-btn" class="btn btn-ghost">Cancel</button>
          </div>
        </form>
      </div>
    `;
  }

  _bindEvents(vm) {
    const f = this.rootEl.querySelector('#discharge-filter-form');
    if (f) {
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        this.controller.loadDischarges({ wardId: fd.get('wardId'), period: fd.get('period') }, this);
      });
    }
    const clearBtn = this.rootEl.querySelector('#dis-clear-filters');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => this.controller.loadDischarges({ wardId: 'ALL', period: 'ALL' }, this));
    }
    const retry = this.rootEl.querySelector('#dis-retry-btn');
    if (retry) retry.addEventListener('click', () => this.controller.loadDischarges(vm.filter, this));
    this.rootEl.querySelectorAll('.dis-view-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.inspectStay(b.dataset.stayId, this));
    });
    this.rootEl.querySelectorAll('.dis-edit-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.openEditor(b.dataset.stayId, this));
    });

    const detailEdit = this.rootEl.querySelector('#dis-detail-edit-btn');
    if (detailEdit && vm.inspectedStay) {
      detailEdit.addEventListener('click', () => this.controller.openEditor(vm.inspectedStay.stayId, this));
    }
    const detailClose = this.rootEl.querySelector('#dis-detail-close-btn');
    if (detailClose) {
      detailClose.addEventListener('click', () => this.controller.closeDetail(this));
    }

    const ef = this.rootEl.querySelector('#discharge-editor-form');
    if (ef) {
      const statusSel = ef.querySelector('#dis-next-status');
      const actualGrp = ef.querySelector('#dis-actual-at-group');
      const cancelGrp = ef.querySelector('#dis-cancel-reason-group');
      const actualInp = ef.querySelector('#dis-actual-at');
      const cancelInp = ef.querySelector('#dis-cancel-reason');

      if (statusSel) {
        statusSel.addEventListener('change', () => {
          const val = statusSel.value;
          const isDischarged = val === DischargeStatus.DISCHARGED;
          const isCancelled = val === DischargeStatus.CANCELLED;
          if (actualGrp) actualGrp.classList.toggle('hidden', !isDischarged);
          if (cancelGrp) cancelGrp.classList.toggle('hidden', !isCancelled);
          if (!isDischarged && actualInp) actualInp.value = '';
          if (!isCancelled && cancelInp) cancelInp.value = '';
        });
      }

      ef.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(ef);
        const nextStatus = fd.get('nextStatus');
        this.controller.submitUpdate(
          vm.inspectedStay.stayId,
          {
            nextStatus,
            plannedAtUtc: localInputToUtcIso(fd.get('plannedAtLocal')),
            actualAtUtc: nextStatus === DischargeStatus.DISCHARGED ? localInputToUtcIso(fd.get('actualAtLocal')) : null,
            cancelReason: nextStatus === DischargeStatus.CANCELLED ? fd.get('cancelReason') : '',
          },
          fd.get('expectedVersion'),
          this
        );
      });
    }
    const cb = this.rootEl.querySelector('#dis-cancel-btn');
    if (cb) cb.addEventListener('click', () => this.controller.cancelEditor(this));
    const inlinePanel = this.rootEl.querySelector('.inline-panel');
    if (inlinePanel) {
      inlinePanel.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          if (vm.editorOpen) this.controller.cancelEditor(this);
          else this.controller.closeDetail(this);
        }
      });
    }
  }

  _applyFocus(vm) {
    const target = vm.focusTarget;
    if (!target) return;
    this.controller.state.focusTarget = null;
    if (target === 'detail') {
      focusAndReveal(this.rootEl.querySelector('#stay-detail-heading'));
    } else if (target === 'editor') {
      focusAndReveal(this.rootEl.querySelector('#dis-next-status'));
    } else if (target === 'editorError') {
      const fieldMap = {
        dischargeStatus: '#dis-next-status',
        plannedAt: '#dis-planned-at',
        actualAt: '#dis-actual-at',
        cancelReason: '#dis-cancel-reason',
      };
      focusAndReveal(this.rootEl.querySelector(fieldMap[vm.editorField] || '#dis-next-status'));
    } else if (target.stayId) {
      const cls = target.type === 'viewBtn' ? '.dis-view-btn' : '.dis-edit-btn';
      const btn = Array.from(this.rootEl.querySelectorAll(cls)).find((b) => b.dataset.stayId === target.stayId);
      focusAndReveal(btn);
    }
  }
}
