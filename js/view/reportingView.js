/**
 * DashboardView (UC-09) and CustomiseView (UC-10) for F05 Power BI Reporting.
 * Clearly marks simulated Power BI responses as adapter mocks, never live Power BI.
 */
import {
  escapeHtml,
  focusAndReveal,
  formatHospitalTime,
  formatShortHospitalTime,
  renderBanner,
  renderIconSvg,
} from './uiHelpers.js';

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
            <p class="subtitle">Aggregated view across beds, discharges, staffing, and equipment · Proposed freshness target: <strong>60 seconds</strong> (NFR-03) · All times ICT (UTC+7) · <em>Simulated Power BI Adapter</em></p>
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
    this._applyFocus();
  }

  _formatKpiValue(v) {
    if (v.displayFormat === 'count-across-slots') {
      return `<p class="kpi-value">${v.value} <span class="kpi-unit">available staff across ${v.total} recorded slots</span></p>`;
    }
    return `<p class="kpi-value">${v.value} <span class="kpi-unit">/ ${v.total} ${escapeHtml(v.unit)}</span></p>`;
  }

  _renderBody(vm) {
    if (vm.loading) return `<div class="state-box state-loading" role="status">Requesting authorised Power BI visualisations...</div>`;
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
      return `
        <div class="state-box" role="status">
          <p><strong>No matching dashboard data</strong> for the selected scope (not zero values).</p>
          <button type="button" id="dash-clear-filters" class="btn btn-secondary">Clear filters</button>
        </div>
      `;
    }

    const selectedId = vm.selectedVisualDetail?.id || null;
    return `
      ${res.isStale ? `<div class="alert alert-warning" role="status">${renderIconSvg('alert', 'inline-svg')}<strong>Stale dashboard data:</strong> One or more resource categories exceed the proposed 60-second freshness target (NFR-03).</div>` : ''}
      <div class="kpi-grid">
        ${res.visuals.map((v) => {
          const isSelected = selectedId === v.id;
          const pct = v.displayFormat === 'count-across-slots'
            ? (v.value > 0 ? 100 : 0)
            : (v.total > 0 ? Math.min(100, Math.round((v.value / v.total) * 100)) : 0);
          return `
            <article class="kpi-card ${v.isStale ? 'kpi-stale' : ''}${isSelected ? ' kpi-card-expanded' : ''}">
              <div class="kpi-top">
                <span class="kpi-cat">${escapeHtml(v.category)}</span>
                ${v.isStale
                  ? `<span class="badge badge-warning"><span class="badge-icon" aria-hidden="true">${renderIconSvg('alert')}</span><span>Stale (&gt;60s)</span></span>`
                  : `<span class="badge badge-ready"><span class="badge-icon" aria-hidden="true">${renderIconSvg('check')}</span><span>Fresh</span></span>`}
              </div>
              <h3>${escapeHtml(v.title)}</h3>
              ${this._formatKpiValue(v)}
              <div class="kpi-bar-track" aria-hidden="true"><div class="kpi-bar-fill" style="width: ${pct}%;"></div></div>
              <p class="kpi-time">Updated: ${escapeHtml(formatShortHospitalTime(v.updatedAtUtc))}</p>
              <button type="button" class="btn btn-sm btn-ghost dash-detail-btn" data-vis-id="${escapeHtml(v.id)}" aria-expanded="${isSelected ? 'true' : 'false'}">${isSelected ? 'Hide details' : 'Inspect metric'}</button>
              ${isSelected ? `
                <div class="kpi-inline-detail" role="region" aria-label="Metric detail for ${escapeHtml(v.title)}">
                  <div class="inline-detail-header">
                    <strong>${escapeHtml(v.title)}</strong>
                    <button type="button" class="btn btn-sm btn-ghost dash-detail-close" aria-label="Close ${escapeHtml(v.title)} details">Close</button>
                  </div>
                  <p>Category: <strong>${escapeHtml(v.category)}</strong> · Current: <strong>${v.value}</strong>${v.displayFormat === 'count-across-slots' ? ` available staff across ${v.total} recorded slots` : ` of ${v.total} ${escapeHtml(v.unit)}`}</p>
                  <p class="helper-text">Source timestamp: ${escapeHtml(formatHospitalTime(v.updatedAtUtc))}</p>
                </div>
              ` : ''}
            </article>
          `;
        }).join('')}
      </div>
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
    if (retry) retry.addEventListener('click', () => this.controller.loadDashboard(vm.filter, this, 'retry'));
    const clearBtn = this.rootEl.querySelector('#dash-clear-filters');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => this.controller.loadDashboard({ departmentId: 'ALL', period: '24h' }, this, 'dept'));
    }
    this.rootEl.querySelectorAll('.dash-detail-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.selectVisual(b.dataset.visId, this));
    });
    const closeBtn = this.rootEl.querySelector('.dash-detail-close');
    if (closeBtn) closeBtn.addEventListener('click', () => this.controller.closeVisual(this));
  }

  _applyFocus() {
    const ft = typeof this.controller.consumeFocusTarget === 'function' ? this.controller.consumeFocusTarget() : null;
    if (!ft) return;
    if (ft === 'retry') {
      focusAndReveal(this.rootEl.querySelector('#dash-retry-btn'));
    } else if (ft === 'dept') {
      focusAndReveal(this.rootEl.querySelector('#dash-dept-filter'));
    } else if (ft.type === 'detail-close') {
      focusAndReveal(this.rootEl.querySelector('.kpi-inline-detail .dash-detail-close'));
    } else if (ft.type === 'inspect') {
      focusAndReveal(this.rootEl.querySelector(`.dash-detail-btn[data-vis-id="${ft.visId}"]`));
    }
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
    const deptItems = vm.departmentItems || caps.departments.map((id) => ({ id, name: id }));
    const metricsInvalid = vm.customiseField === 'metrics';
    const deptsInvalid = vm.customiseField === 'departmentIds';
    const layoutInvalid = vm.customiseField === 'layout';
    const viewNameInvalid = vm.customiseField === 'personalViews' || vm.customiseField === 'viewName';

    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f05-cust-heading">
        <div class="panel-header">
          <div>
            <h2 id="f05-cust-heading">F05: Customise Dashboard or Report (UC-10)</h2>
            <p class="subtitle">Customisation is a <strong>Must</strong> capability · Saving personal views is a <strong>Should</strong> feature (${vm.personalViewsEnabled ? 'Enabled' : 'Disabled'}).</p>
          </div>
          ${vm.savedView ? `<span class="meta-chip">Saved view active (v${vm.savedView.version})</span>` : '<span class="meta-chip">No saved personal view</span>'}
        </div>

        ${renderBanner(vm.customiseBanner)}
        ${vm.customiseError ? `<div class="alert alert-error" role="alert"><strong>Validation error${vm.customiseField ? ` (${escapeHtml(vm.customiseField)})` : ''}:</strong> ${escapeHtml(vm.customiseError)}</div>` : ''}

        <form id="customise-form" class="editor-card">
          <div class="form-grid">
            <fieldset id="cust-metrics-group" class="field-group${metricsInvalid ? ' field-invalid' : ''}"${metricsInvalid ? ' aria-invalid="true"' : ''} tabindex="-1">
              <legend>Permitted metrics (role: ${escapeHtml(vm.session.role)})</legend>
              ${caps.metrics.map((m) => `
                <label class="checkbox-row">
                  <input type="checkbox" name="metrics" value="${escapeHtml(m.id)}"${draft.metrics.includes(m.id) ? ' checked' : ''}${metricsInvalid ? ' aria-invalid="true"' : ''}>
                  <span>${escapeHtml(m.label)}</span>
                </label>
              `).join('')}
              ${vm.session.restrictedMetrics.length > 0 ? `<p class="helper-text">Restricted for this role (hidden): ${escapeHtml(vm.session.restrictedMetrics.join(', '))}</p>` : ''}
            </fieldset>

            <fieldset id="cust-depts-group" class="field-group${deptsInvalid ? ' field-invalid' : ''}"${deptsInvalid ? ' aria-invalid="true"' : ''} tabindex="-1">
              <legend>Permitted department filters</legend>
              ${deptItems.map((d) => `
                <label class="checkbox-row">
                  <input type="checkbox" name="departmentIds" value="${escapeHtml(d.id)}"${draft.departmentIds.includes(d.id) ? ' checked' : ''}${deptsInvalid ? ' aria-invalid="true"' : ''}>
                  <span>${escapeHtml(d.name)}${d.name !== d.id ? ` <span class="helper-text">(${escapeHtml(d.id)})</span>` : ''}</span>
                </label>
              `).join('')}
            </fieldset>

            <div class="field">
              <label for="cust-layout">Layout</label>
              <select id="cust-layout" name="layout"${layoutInvalid ? ' aria-invalid="true"' : ''}>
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
                <label for="cust-view-name">View name</label>
                <input id="cust-view-name" name="viewName" type="text" value="${escapeHtml(vm.savedView ? vm.savedView.name : 'My Shift Overview')}"${viewNameInvalid ? ' aria-invalid="true"' : ''}>
              </div>
            ` : ''}
          </div>

          <div class="form-actions">
            <button type="button" id="cust-preview-btn" class="btn btn-primary">Preview report</button>
            ${vm.personalViewsEnabled ? '<button type="button" id="cust-save-btn" class="btn btn-secondary">Save personal view</button>' : ''}
            <button type="button" id="cust-cancel-btn" class="btn btn-ghost">Cancel</button>
          </div>
        </form>

        ${vm.previewResult ? this._renderPreview(vm, draft, caps) : ''}
      </section>
    `;
    this._bindEvents();
    this._applyFocus(vm);
  }

  _renderPreview(vm, draft, caps) {
    const layoutLabel = caps.layouts.find((l) => l.id === draft.layout)?.label || draft.layout;
    const periodLabel = draft.period === '7d' ? 'Last 7 days' : 'Last 24 hours';
    const layoutClass =
      draft.layout === 'compact'
        ? 'preview-layout-compact'
        : draft.layout === 'executive-dense'
          ? 'preview-layout-executive'
          : 'preview-layout-grid';

    const itemsHtml = vm.previewResult.visuals.map((v) => {
      const valueText = v.displayFormat === 'count-across-slots'
        ? `${v.value} available across ${v.total} slots`
        : `${v.value} / ${v.total}`;
      if (draft.layout === 'compact') {
        return `
          <div class="kpi-card preview-compact-row">
            <div class="preview-compact-meta">
              <span class="kpi-cat">${escapeHtml(v.category)}</span>
              <h4>${escapeHtml(v.title)}</h4>
            </div>
            <p class="kpi-value">${v.value} <span class="kpi-unit">${v.displayFormat === 'count-across-slots' ? `available across ${v.total} slots` : `/ ${v.total}`}</span></p>
          </div>
        `;
      }
      if (draft.layout === 'executive-dense') {
        return `
          <div class="kpi-card preview-exec-tile">
            <span class="kpi-cat">${escapeHtml(v.category)}</span>
            <h4>${escapeHtml(v.title)}</h4>
            <p class="kpi-value">${escapeHtml(valueText)}</p>
          </div>
        `;
      }
      return `
        <div class="kpi-card">
          <span class="kpi-cat">${escapeHtml(v.category)}</span>
          <h4>${escapeHtml(v.title)}</h4>
          <p class="kpi-value">${v.value} <span class="kpi-unit">${v.displayFormat === 'count-across-slots' ? `available across ${v.total} slots` : `/ ${v.total}`}</span></p>
        </div>
      `;
    }).join('');

    return `
      <div class="detail-card" role="region" aria-labelledby="customise-preview-heading">
        <h3 id="customise-preview-heading" tabindex="-1">Preview (${escapeHtml(layoutLabel)} - ${escapeHtml(periodLabel)} - unsaved until saved)</h3>
        <div id="customise-preview" class="${layoutClass}">
          ${itemsHtml}
        </div>
      </div>
    `;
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
        this.controller.previewReport(config, this, true);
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

  _applyFocus(vm) {
    const ft = typeof this.controller.consumeFocusTarget === 'function' ? this.controller.consumeFocusTarget() : null;
    if (!ft) return;
    if (ft === 'preview') {
      focusAndReveal(this.rootEl.querySelector('#customise-preview-heading'));
    } else if (ft === 'banner') {
      focusAndReveal(this.rootEl.querySelector('.alert'));
    } else if (ft === 'error-field') {
      let target = null;
      if (vm.customiseField === 'metrics') {
        target = this.rootEl.querySelector('#cust-metrics-group input[name="metrics"]') || this.rootEl.querySelector('#cust-metrics-group');
      } else if (vm.customiseField === 'departmentIds') {
        target = this.rootEl.querySelector('#cust-depts-group input[name="departmentIds"]') || this.rootEl.querySelector('#cust-depts-group');
      } else if (vm.customiseField === 'layout') {
        target = this.rootEl.querySelector('#cust-layout');
      } else if (vm.customiseField === 'personalViews' || vm.customiseField === 'viewName') {
        target = this.rootEl.querySelector('#cust-view-name');
      }
      focusAndReveal(target || this.rootEl.querySelector('.alert-error'));
    }
  }
}
