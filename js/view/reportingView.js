/**
 * DashboardView (UC-09) and CustomiseView (UC-10) for F05 Power BI Reporting.
 * Clearly marks simulated Power BI responses as adapter mocks, never live Power BI.
 */
import { escapeHtml, formatHospitalTime, renderBanner } from './uiHelpers.js';

export class DashboardView {
  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f05-dash-heading">
        <div class="panel-header">
          <div>
            <h2 id="f05-dash-heading">F05: Operational Dashboard (UC-09)</h2>
            <p class="subtitle">Aggregated view across beds, discharges, staffing, and equipment · Proposed freshness target: <strong>60 seconds</strong> (NFR-03) · <em>Simulated Power BI Adapter</em></p>
          </div>
          <span class="meta-chip">Mocked Power BI Service</span>
        </div>

        <form id="dash-filter-form" class="filter-bar" aria-label="Dashboard scope filters">
          <div class="field">
            <label for="dash-dept-filter">Department scope</label>
            <select id="dash-dept-filter" name="departmentId">
              <option value="ALL"${vm.filter.departmentId === 'ALL' ? ' selected' : ''}>All permitted departments</option>
              ${vm.departments.map((d) => `<option value="${escapeHtml(d.id)}"${vm.filter.departmentId === d.id ? ' selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="dash-period-filter">Reporting window</label>
            <select id="dash-period-filter" name="period">
              <option value="24h"${vm.filter.period === '24h' ? ' selected' : ''}>Last 24 hours</option>
              <option value="7d"${vm.filter.period === '7d' ? ' selected' : ''}>Last 7 days</option>
            </select>
          </div>
          <div class="filter-actions">
            <button type="submit" class="btn btn-primary">Refresh dashboard</button>
          </div>
        </form>

        ${this._renderBody(vm)}
      </section>
    `;
    this._bindEvents(vm);
  }

  _renderBody(vm) {
    if (vm.loading) return `<div class="state-box" role="status">Requesting authorised Power BI visualisations...</div>`;
    if (vm.dashboardError) {
      return `
        <div class="state-box state-error" role="alert">
          <p><strong>Power BI service error:</strong> ${escapeHtml(vm.dashboardError)}</p>
          <button type="button" id="dash-retry-btn" class="btn btn-secondary">Retry</button>
        </div>
      `;
    }
    const res = vm.dashboardResult;
    if (!res) return '';
    if (res.empty) {
      return `<div class="state-box" role="status"><p><strong>No matching dashboard data</strong> for the selected scope (not zero values).</p></div>`;
    }

    return `
      ${res.isStale ? '<div class="alert alert-warning" role="status">▲ <strong>Stale dashboard data:</strong> One or more resource categories exceed the proposed 60-second freshness target (NFR-03).</div>' : ''}
      <div class="kpi-grid">
        ${res.visuals.map((v) => `
          <article class="kpi-card ${v.isStale ? 'kpi-stale' : ''}">
            <div class="kpi-top">
              <span class="kpi-cat">${escapeHtml(v.category)}</span>
              ${v.isStale ? '<span class="badge badge-warning">▲ Stale (&gt;60s)</span>' : '<span class="badge badge-ready">✓ Fresh</span>'}
            </div>
            <h3>${escapeHtml(v.title)}</h3>
            <p class="kpi-value">${v.value} <span class="kpi-unit">/ ${v.total} ${escapeHtml(v.unit)}</span></p>
            <p class="kpi-time">Updated: ${escapeHtml(formatHospitalTime(v.updatedAtUtc))}</p>
            <button type="button" class="btn btn-sm btn-ghost dash-detail-btn" data-vis-id="${escapeHtml(v.id)}">Inspect metric</button>
          </article>
        `).join('')}
      </div>
      ${vm.selectedVisualDetail ? `
        <div class="detail-card" role="region" aria-label="Selected metric breakdown">
          <h3>Metric Detail: ${escapeHtml(vm.selectedVisualDetail.title)}</h3>
          <p>Category: <strong>${escapeHtml(vm.selectedVisualDetail.category)}</strong> · Current Value: <strong>${vm.selectedVisualDetail.value}</strong> of ${vm.selectedVisualDetail.total} ${escapeHtml(vm.selectedVisualDetail.unit)} · Source timestamp: ${escapeHtml(formatHospitalTime(vm.selectedVisualDetail.updatedAtUtc))}</p>
        </div>
      ` : ''}
    `;
  }

  _bindEvents(vm) {
    const f = this.rootEl.querySelector('#dash-filter-form');
    if (f) {
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(f);
        this.controller.loadDashboard({ departmentId: fd.get('departmentId'), period: fd.get('period') }, this);
      });
    }
    const retry = this.rootEl.querySelector('#dash-retry-btn');
    if (retry) retry.addEventListener('click', () => this.controller.loadDashboard(vm.filter, this));
    this.rootEl.querySelectorAll('.dash-detail-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.selectVisual(b.dataset.visId, this));
    });
  }
}

export class CustomiseView {
  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    const caps = vm.capabilities;
    const draft = vm.customiseDraft || { metrics: [], departmentIds: [], period: '24h', layout: 'grid' };
    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f05-cust-heading">
        <div class="panel-header">
          <div>
            <h2 id="f05-cust-heading">F05: Customise Dashboard or Report (UC-10)</h2>
            <p class="subtitle">Customisation is a <strong>Must</strong> capability · Personal saved views are a <strong>Should</strong> feature (${vm.personalViewsEnabled ? 'Enabled' : 'Disabled'}).</p>
          </div>
          ${vm.savedView ? `<span class="meta-chip">Saved view active (v${vm.savedView.version})</span>` : '<span class="meta-chip">No saved personal view</span>'}
        </div>

        ${renderBanner(vm.customiseBanner)}
        ${vm.customiseError ? `<div class="alert alert-error" role="alert"><strong>Validation error${vm.customiseField ? ` (${escapeHtml(vm.customiseField)})` : ''}:</strong> ${escapeHtml(vm.customiseError)}</div>` : ''}

        <form id="customise-form" class="editor-card">
          <div class="form-grid">
            <fieldset class="field-group">
              <legend>Permitted metrics (role: ${escapeHtml(vm.session.role)})</legend>
              ${caps.metrics.map((m) => `
                <label class="checkbox-row">
                  <input type="checkbox" name="metrics" value="${escapeHtml(m.id)}"${draft.metrics.includes(m.id) ? ' checked' : ''}>
                  <span>${escapeHtml(m.label)}</span>
                </label>
              `).join('')}
              ${vm.session.restrictedMetrics.length > 0 ? `<p class="helper-text">Restricted for this role (hidden): ${escapeHtml(vm.session.restrictedMetrics.join(', '))}</p>` : ''}
            </fieldset>

            <fieldset class="field-group">
              <legend>Permitted department filters</legend>
              ${caps.departments.map((d) => `
                <label class="checkbox-row">
                  <input type="checkbox" name="departmentIds" value="${escapeHtml(d)}"${draft.departmentIds.includes(d) ? ' checked' : ''}>
                  <span>${escapeHtml(d)}</span>
                </label>
              `).join('')}
            </fieldset>

            <div class="field">
              <label for="cust-layout">Layout</label>
              <select id="cust-layout" name="layout">
                ${caps.layouts.map((l) => `<option value="${escapeHtml(l.id)}"${draft.layout === l.id ? ' selected' : ''}>${escapeHtml(l.label)}</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label for="cust-period">Period</label>
              <select id="cust-period" name="period">
                <option value="24h"${draft.period === '24h' ? ' selected' : ''}>Last 24 hours</option>
                <option value="7d"${draft.period === '7d' ? ' selected' : ''}>Last 7 days</option>
              </select>
            </div>

            ${vm.personalViewsEnabled ? `
              <div class="field">
                <label for="cust-view-name">Personal view name (Should feature)</label>
                <input id="cust-view-name" name="viewName" type="text" value="${escapeHtml(vm.savedView ? vm.savedView.name : 'My Shift Overview')}">
              </div>
            ` : ''}
          </div>

          <div class="form-actions">
            <button type="button" id="cust-preview-btn" class="btn btn-primary">Preview report</button>
            ${vm.personalViewsEnabled ? '<button type="button" id="cust-save-btn" class="btn btn-secondary">Save personal view</button>' : ''}
            <button type="button" id="cust-cancel-btn" class="btn btn-ghost">Cancel</button>
          </div>
        </form>

        ${vm.previewResult ? `
          <div class="detail-card" role="region" aria-label="Customised report preview">
            <h3>Preview (${escapeHtml(draft.layout)} · ${escapeHtml(draft.period)} - unsaved until saved)</h3>
            <div class="kpi-grid">
              ${vm.previewResult.visuals.map((v) => `
                <div class="kpi-card">
                  <span class="kpi-cat">${escapeHtml(v.category)}</span>
                  <h4>${escapeHtml(v.title)}</h4>
                  <p class="kpi-value">${v.value} <span class="kpi-unit">/ ${v.total}</span></p>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </section>
    `;
    this._bindEvents();
  }

  _collectForm() {
    const form = this.rootEl.querySelector('#customise-form');
    const fd = new FormData(form);
    return {
      config: {
        metrics: fd.getAll('metrics'),
        departmentIds: fd.getAll('departmentIds'),
        layout: fd.get('layout'),
        period: fd.get('period'),
      },
      viewName: fd.get('viewName') || 'My Operational View',
    };
  }

  _bindEvents() {
    const pBtn = this.rootEl.querySelector('#cust-preview-btn');
    if (pBtn) {
      pBtn.addEventListener('click', () => {
        const { config } = this._collectForm();
        this.controller.previewReport(config, this);
      });
    }
    const sBtn = this.rootEl.querySelector('#cust-save-btn');
    if (sBtn) {
      sBtn.addEventListener('click', () => {
        const { config, viewName } = this._collectForm();
        this.controller.savePersonalView(config, viewName, this);
      });
    }
    const cBtn = this.rootEl.querySelector('#cust-cancel-btn');
    if (cBtn) cBtn.addEventListener('click', () => this.controller.cancelCustomise(this));
  }
}
