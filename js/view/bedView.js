/**
 * BedView renders F01 Bed Availability (UC-01 & UC-02).
 * Pure view layer: renders view-model and dispatches UI actions to BedController.
 */
import { BedStatus } from '../model/entities.js';
import { escapeHtml, formatHospitalTime, renderBanner, renderStatusBadge } from './uiHelpers.js';

export class BedView {
  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    const scopeText = vm.session.wardScope.join(', ');
    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f01-heading">
        <div class="panel-header">
          <div>
            <h2 id="f01-heading">F01: Bed Availability (UC-01 / UC-02)</h2>
            <p class="subtitle">Permitted wards: <strong>${escapeHtml(scopeText)}</strong> · Only <strong>Ready</strong> beds count as available · <em>${escapeHtml(vm.freshnessThresholdNote)}</em></p>
          </div>
          <div class="metric-pill" aria-label="Available Ready beds count">
            Available (Ready): <strong>${vm.availableCount}</strong>
          </div>
        </div>

        ${renderBanner(vm.banner)}

        <form id="bed-filter-form" class="filter-bar" aria-label="Bed availability filters">
          <div class="field">
            <label for="bed-ward-filter">Ward</label>
            <select id="bed-ward-filter" name="wardId">
              <option value="ALL"${vm.filter.wardId === 'ALL' ? ' selected' : ''}>All permitted wards</option>
              ${vm.wards.map((w) => `<option value="${escapeHtml(w.id)}"${vm.filter.wardId === w.id ? ' selected' : ''}>${escapeHtml(w.id)} — ${escapeHtml(w.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="bed-cat-filter">Bed category</label>
            <select id="bed-cat-filter" name="category">
              <option value="ALL"${vm.filter.category === 'ALL' ? ' selected' : ''}>All categories</option>
              ${vm.categories.map((c) => `<option value="${escapeHtml(c)}"${vm.filter.category === c ? ' selected' : ''}>${escapeHtml(c)}</option>`).join('')}
            </select>
          </div>
          <div class="filter-actions">
            <button type="submit" class="btn btn-primary">Apply filters</button>
          </div>
        </form>

        ${this._renderBody(vm)}
        ${vm.editorOpen && vm.selectedBed ? this._renderEditor(vm) : ''}
      </section>
    `;

    this._bindEvents(vm);
  }

  _renderBody(vm) {
    if (vm.loading) {
      return `<div class="state-box" role="status" aria-live="polite">Loading bed availability records...</div>`;
    }
    if (vm.error) {
      return `
        <div class="state-box state-error" role="alert">
          <p><strong>Bed source unavailable:</strong> ${escapeHtml(vm.error)}</p>
          <button type="button" id="bed-retry-btn" class="btn btn-secondary">Retry</button>
        </div>
      `;
    }
    if (!vm.items || vm.items.length === 0) {
      return `
        <div class="state-box" role="status">
          <p><strong>No matching beds found</strong> for the selected ward and category filters (not zero capacity).</p>
        </div>
      `;
    }

    return `
      <div class="table-wrap" role="region" aria-label="Bed availability list" tabindex="0">
        <table class="data-table">
          <thead>
            <tr>
              <th>Bed ID</th>
              <th>Ward</th>
              <th>Category</th>
              <th>Status</th>
              <th>Last Updated / Freshness</th>
              <th>Version</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${vm.items.map((b) => {
              const freshnessBadge = b.freshnessState === 'stale'
                ? '<span class="badge badge-warning">▲ Stale data</span>'
                : b.freshnessState === 'unknown'
                  ? '<span class="badge badge-unknown">? Freshness unknown</span>'
                  : '';
              return `
                <tr>
                  <td><strong>${escapeHtml(b.bedId)}</strong></td>
                  <td>${escapeHtml(b.wardId)}</td>
                  <td>${escapeHtml(b.category)}</td>
                  <td>${renderStatusBadge(b.status)}</td>
                  <td>
                    <div>${escapeHtml(formatHospitalTime(b.updatedAtUtc))}</div>
                    ${freshnessBadge ? `<div>${freshnessBadge}</div>` : ''}
                  </td>
                  <td>v${b.version}</td>
                  <td>
                    <button type="button" class="btn btn-sm btn-secondary bed-edit-btn" data-bed-id="${escapeHtml(b.bedId)}">
                      ${vm.canEdit ? 'Update status' : 'Attempt update (RBAC check)'}
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  _renderEditor(vm) {
    const b = vm.selectedBed;
    return `
      <div class="editor-card" role="region" aria-labelledby="bed-editor-heading">
        <div class="editor-header">
          <h3 id="bed-editor-heading">UC-02: Update Bed Status — ${escapeHtml(b.bedId)} (${escapeHtml(b.wardId)})</h3>
          <span class="meta-chip">Current: ${escapeHtml(b.status)} · v${b.version}</span>
        </div>
        <p class="helper-text">Proposed rules (Section 3.1.5, awaiting hospital validation): Ready ↔ Occupied/Out of service; Occupied → Cleaning only; Cleaning → Ready/Out of service; Out of service → Cleaning.</p>
        ${vm.editorError ? `<div class="alert alert-error" role="alert"><strong>Update rejected${vm.editorField ? ` (${escapeHtml(vm.editorField)})` : ''}:</strong> ${escapeHtml(vm.editorError)}</div>` : ''}
        ${vm.conflictRecord ? `<div class="alert alert-warning" role="status">Latest committed record loaded: <strong>${escapeHtml(vm.conflictRecord.status)}</strong> (v${vm.conflictRecord.version}) by ${escapeHtml(vm.conflictRecord.updatedBy)}. Review and resubmit if still intended.</div>` : ''}
        <form id="bed-editor-form" class="form-grid">
          <input type="hidden" name="expectedVersion" value="${b.version}">
          <div class="field">
            <label for="bed-next-status">Proposed status</label>
            <select id="bed-next-status" name="status">
              <option value="">-- Select status --</option>
              ${Object.values(BedStatus).map((s) => `<option value="${escapeHtml(s)}"${b.status === s ? ' selected' : ''}>${escapeHtml(s)}</option>`).join('')}
              <option value="RESERVED">RESERVED (Invalid test code)</option>
            </select>
          </div>
          <div class="field">
            <label for="bed-evidence">Operational evidence / reason</label>
            <input id="bed-evidence" name="evidenceNote" type="text" value="${escapeHtml(b.evidenceNote)}" placeholder="e.g., Cleaning sign-off, Linked admission, Repair clearance">
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Save bed status</button>
            <button type="button" id="bed-cancel-btn" class="btn btn-ghost">Cancel</button>
          </div>
        </form>
      </div>
    `;
  }

  _bindEvents(vm) {
    const filterForm = this.rootEl.querySelector('#bed-filter-form');
    if (filterForm) {
      filterForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(filterForm);
        this.controller.loadBeds({ wardId: fd.get('wardId'), category: fd.get('category') }, this);
      });
    }
    const retryBtn = this.rootEl.querySelector('#bed-retry-btn');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => this.controller.loadBeds(vm.filter, this));
    }
    this.rootEl.querySelectorAll('.bed-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.controller.openEditor(btn.dataset.bedId, this));
    });
    const editorForm = this.rootEl.querySelector('#bed-editor-form');
    if (editorForm) {
      editorForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(editorForm);
        this.controller.submitStatus(
          vm.selectedBed.bedId,
          fd.get('status'),
          fd.get('evidenceNote'),
          fd.get('expectedVersion'),
          this
        );
      });
    }
    const cancelBtn = this.rootEl.querySelector('#bed-cancel-btn');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => this.controller.cancelEditor(this));
    }
  }
}
