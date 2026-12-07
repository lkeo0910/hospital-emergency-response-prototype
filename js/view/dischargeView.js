/**
 * DischargeView renders F02 Discharge Information (UC-03 & UC-04).
 */
import { DischargeStatus } from '../model/entities.js';
import {
  escapeHtml,
  formatHospitalTime,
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
            <p class="subtitle">Minimal stay coordination record (not an EHR) · Times stored in UTC and displayed in Hospital Local Time (UTC+07:00) · Completing discharge does <strong>not</strong> make the linked bed Ready.</p>
          </div>
        </div>

        ${renderBanner(vm.banner)}

        <form id="discharge-filter-form" class="filter-bar" aria-label="Discharge record filters">
          <div class="field">
            <label for="dis-ward-filter">Ward</label>
            <select id="dis-ward-filter" name="wardId">
              <option value="ALL"${vm.filter.wardId === 'ALL' ? ' selected' : ''}>All permitted wards</option>
              ${vm.wards.map((w) => `<option value="${escapeHtml(w.id)}"${vm.filter.wardId === w.id ? ' selected' : ''}>${escapeHtml(w.id)} — ${escapeHtml(w.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="dis-period-filter">Reporting period</label>
            <select id="dis-period-filter" name="period">
              <option value="ALL"${vm.filter.period === 'ALL' ? ' selected' : ''}>All periods</option>
              <option value="today"${vm.filter.period === 'today' ? ' selected' : ''}>Last 24h / Today</option>
              <option value="next-6h"${vm.filter.period === 'next-6h' ? ' selected' : ''}>Next 6 hours</option>
              <option value="empty-window"${vm.filter.period === 'empty-window' ? ' selected' : ''}>Empty period (test no matches)</option>
            </select>
          </div>
          <div class="filter-actions">
            <button type="submit" class="btn btn-primary">Apply filters</button>
          </div>
        </form>

        ${this._renderBody(vm)}
        ${vm.inspectedStay && !vm.editorOpen ? this._renderDetail(vm) : ''}
        ${vm.inspectedStay && vm.editorOpen ? this._renderEditor(vm) : ''}
      </section>
    `;
    this._bindEvents(vm);
  }

  _renderBody(vm) {
    if (vm.loading) return `<div class="state-box" role="status">Loading permitted discharge records...</div>`;
    if (vm.error) {
      return `
        <div class="state-box state-error" role="alert">
          <p><strong>Discharge service unavailable:</strong> ${escapeHtml(vm.error)}</p>
          <button type="button" id="dis-retry-btn" class="btn btn-secondary">Retry</button>
        </div>
      `;
    }
    if (!vm.items || vm.items.length === 0) {
      return `<div class="state-box" role="status"><p><strong>No matching discharge records</strong> for the selected ward and period (no false zero-discharge count).</p></div>`;
    }
    return `
      <div class="table-wrap" role="region" aria-label="Discharge records" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Stay ID</th>
              <th>Ward / Bed</th>
              <th>Status</th>
              <th>Admission (Read-Only)</th>
              <th>Planned Discharge</th>
              <th>Actual Departure</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${vm.items.map((s) => `
              <tr>
                <td><strong>${escapeHtml(s.stayId)}</strong></td>
                <td>${escapeHtml(s.wardId)} / ${escapeHtml(s.bedId)}</td>
                <td>${renderStatusBadge(s.dischargeStatus)}</td>
                <td>${escapeHtml(formatHospitalTime(s.admissionAtUtc))}</td>
                <td>${s.plannedAtUtc ? escapeHtml(formatHospitalTime(s.plannedAtUtc)) : '—'}</td>
                <td>${s.actualAtUtc ? escapeHtml(formatHospitalTime(s.actualAtUtc)) : '—'}</td>
                <td class="btn-group">
                  <button type="button" class="btn btn-sm btn-ghost dis-view-btn" data-stay-id="${escapeHtml(s.stayId)}">Details</button>
                  <button type="button" class="btn btn-sm btn-secondary dis-edit-btn" data-stay-id="${escapeHtml(s.stayId)}">${vm.canEdit ? 'Edit' : 'Attempt edit'}</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  _renderDetail(vm) {
    const s = vm.inspectedStay;
    return `
      <div class="detail-card" role="region" aria-labelledby="stay-detail-heading">
        <h3 id="stay-detail-heading">Stay Details — ${escapeHtml(s.stayId)}</h3>
        <dl class="kv-grid">
          <div><dt>Ward &amp; Linked Bed</dt><dd>${escapeHtml(s.wardId)} / ${escapeHtml(s.bedId)}</dd></div>
          <div><dt>Discharge Status</dt><dd>${renderStatusBadge(s.dischargeStatus)}</dd></div>
          <div><dt>Admission Time (ADT read-only)</dt><dd>${escapeHtml(formatHospitalTime(s.admissionAtUtc))}</dd></div>
          <div><dt>Planned Discharge</dt><dd>${s.plannedAtUtc ? escapeHtml(formatHospitalTime(s.plannedAtUtc)) : 'Not set'}</dd></div>
          <div><dt>Actual Departure</dt><dd>${s.actualAtUtc ? escapeHtml(formatHospitalTime(s.actualAtUtc)) : 'Not departed'}</dd></div>
          <div><dt>Version / Last Updated</dt><dd>v${s.version} · ${escapeHtml(formatHospitalTime(s.updatedAtUtc))} by ${escapeHtml(s.updatedBy)}</dd></div>
        </dl>
      </div>
    `;
  }

  _renderEditor(vm) {
    const s = vm.inspectedStay;
    return `
      <div class="editor-card" role="region" aria-labelledby="dis-editor-heading">
        <div class="editor-header">
          <h3 id="dis-editor-heading">UC-04: Update Discharge — ${escapeHtml(s.stayId)} (${escapeHtml(s.wardId)})</h3>
          <span class="meta-chip">Current: ${escapeHtml(s.dischargeStatus)} · v${s.version}</span>
        </div>
        <p class="helper-text">Read-only Admission: <strong>${escapeHtml(formatHospitalTime(s.admissionAtUtc))}</strong>. Overdue planned times remain valid; actual departure requires Discharged status and must be between admission and current time.</p>
        ${vm.editorError ? `<div class="alert alert-error" role="alert"><strong>Update rejected${vm.editorField ? ` (${escapeHtml(vm.editorField)})` : ''}:</strong> ${escapeHtml(vm.editorError)}</div>` : ''}
        ${vm.conflictRecord ? `<div class="alert alert-warning" role="status">Latest committed stay loaded: <strong>${escapeHtml(vm.conflictRecord.dischargeStatus)}</strong> (v${vm.conflictRecord.version}). Review before resubmitting.</div>` : ''}
        <form id="discharge-editor-form" class="form-grid">
          <input type="hidden" name="expectedVersion" value="${s.version}">
          <div class="field">
            <label for="dis-next-status">Discharge status</label>
            <select id="dis-next-status" name="nextStatus">
              ${Object.values(DischargeStatus).map((st) => `<option value="${escapeHtml(st)}"${s.dischargeStatus === st ? ' selected' : ''}>${escapeHtml(st)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="dis-planned-at">Planned discharge (Local ICT)</label>
            <input id="dis-planned-at" name="plannedAtLocal" type="datetime-local" value="${escapeHtml(toLocalDateTimeInputValue(s.plannedAtUtc))}">
          </div>
          <div class="field">
            <label for="dis-actual-at">Actual departure (Required if Discharged)</label>
            <input id="dis-actual-at" name="actualAtLocal" type="datetime-local" value="${escapeHtml(toLocalDateTimeInputValue(s.actualAtUtc))}">
          </div>
          <div class="field">
            <label for="dis-cancel-reason">Cancellation reason (Required if Cancelled)</label>
            <input id="dis-cancel-reason" name="cancelReason" type="text" value="${escapeHtml(s.cancelReason)}" placeholder="Reason if cancelling discharge">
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
    const retry = this.rootEl.querySelector('#dis-retry-btn');
    if (retry) retry.addEventListener('click', () => this.controller.loadDischarges(vm.filter, this));
    this.rootEl.querySelectorAll('.dis-view-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.inspectStay(b.dataset.stayId, this));
    });
    this.rootEl.querySelectorAll('.dis-edit-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.openEditor(b.dataset.stayId, this));
    });
    const ef = this.rootEl.querySelector('#discharge-editor-form');
    if (ef) {
      ef.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(ef);
        this.controller.submitUpdate(
          vm.inspectedStay.stayId,
          {
            nextStatus: fd.get('nextStatus'),
            plannedAtUtc: localInputToUtcIso(fd.get('plannedAtLocal')),
            actualAtUtc: localInputToUtcIso(fd.get('actualAtLocal')),
            cancelReason: fd.get('cancelReason'),
          },
          fd.get('expectedVersion'),
          this
        );
      });
    }
    const cb = this.rootEl.querySelector('#dis-cancel-btn');
    if (cb) cb.addEventListener('click', () => this.controller.cancelEditor(this));
  }
}
