/**
 * AdminView (UC-11) and SyncView (UC-12 + Audit/Failure Log inspection) for F06.
 */
import {
  escapeHtml,
  focusAndReveal,
  formatHospitalTime,
  formatShortHospitalTime,
  renderBanner,
  renderStatusBadge,
} from './uiHelpers.js';

const CATEGORY_META = Object.freeze({
  Ward: { plural: 'Wards', singular: 'ward' },
  Department: { plural: 'Departments', singular: 'department' },
  StaffRole: { plural: 'Staff roles', singular: 'staff role' },
  Shift: { plural: 'Shifts', singular: 'shift' },
  EquipmentType: { plural: 'Equipment types', singular: 'equipment type' },
  Location: { plural: 'Equipment locations', singular: 'equipment location' },
});

function getCategoryMeta(cat) {
  return CATEGORY_META[cat] || { plural: cat, singular: String(cat || 'entry').toLowerCase() };
}

function renderLabeledCounts(s) {
  return `
    <div class="labeled-counts">
      <span class="count-chip" data-outcome="${s.acceptedCount ? 'accepted' : 'zero'}">Accepted: <strong>${s.acceptedCount}</strong></span>
      <span class="count-chip" data-outcome="${s.duplicateCount ? 'duplicate' : 'zero'}">Skipped (duplicate): <strong>${s.duplicateCount}</strong></span>
      <span class="count-chip" data-outcome="${s.rejectedCount ? 'rejected' : 'zero'}">Rejected: <strong>${s.rejectedCount}</strong></span>
      <span class="count-chip" data-outcome="${s.conflictCount ? 'conflict' : 'zero'}">Conflicts: <strong>${s.conflictCount}</strong></span>
      <span class="count-chip" data-outcome="${s.failedCount ? 'failed' : 'zero'}">Failed: <strong>${s.failedCount}</strong></span>
    </div>
  `;
}

export class AdminView {
  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    if (vm.accessError) {
      this.rootEl.innerHTML = `
        <section class="panel" aria-labelledby="f06-admin-heading">
          <h2 id="f06-admin-heading">F06: Knowledge-Level Data Administration (UC-11)</h2>
          <div class="readonly-notice alert alert-error" role="alert">
            <p><strong>Hospital Administrator role required.</strong> Switch persona to <strong>Kiet SysAdmin (Hospital Administrator)</strong> in the Demo Harness to manage reference data.</p>
            <p class="helper-text">${escapeHtml(vm.accessError)}</p>
          </div>
        </section>
      `;
      return;
    }

    const meta = getCategoryMeta(vm.category);
    const depsById = vm.dependenciesById || {};

    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f06-admin-heading">
        <div class="panel-header">
          <div>
            <h2 id="f06-admin-heading">F06: Knowledge-Level Data Administration (UC-11)</h2>
            <p class="subtitle">Manage shared classification categories · Deactivation is blocked if active operational records depend on the entry.</p>
          </div>
          <button type="button" id="ref-add-btn" class="btn btn-primary">Add ${escapeHtml(meta.singular)}</button>
        </div>

        ${renderBanner(vm.banner)}

        <div class="tab-strip" role="tablist" aria-label="Reference categories">
          ${vm.categories.map((cat) => {
            const cMeta = getCategoryMeta(cat);
            const active = vm.category === cat;
            return `
              <button type="button" role="tab" aria-selected="${active}" tabindex="${active ? '0' : '-1'}" class="tab-btn ${active ? 'active' : ''}" data-cat="${escapeHtml(cat)}">${escapeHtml(cMeta.plural)}</button>
            `;
          }).join('')}
        </div>

        ${vm.formMode === 'create' ? this._renderForm(vm, meta) : ''}

        <div class="table-wrap" role="region" aria-label="${escapeHtml(meta.plural)} reference entries" tabindex="0">
          <table class="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Code</th>
                <th>State</th>
                <th>Version</th>
                <th>Actions &amp; Dependencies</th>
              </tr>
            </thead>
            <tbody>
              ${vm.items.map((item) => {
                const deps = depsById[item.id] || [];
                const isEditingRow = vm.formMode === 'edit' && vm.selectedItem?.id === item.id;
                const depPill = !item.active
                  ? '<span class="helper-text">Deactivated</span>'
                  : deps.length > 0
                    ? `<span class="dep-pill dep-pill-blocked">Blocked: ${deps.length} ${deps.length === 1 ? 'record' : 'records'} (${escapeHtml(deps.slice(0, 3).join(', '))}${deps.length > 3 ? ', ...' : ''})</span>`
                    : '<span class="dep-pill">No active dependencies</span>';
                return `
                  <tr>
                    <td><strong>${escapeHtml(item.id)}</strong></td>
                    <td>${escapeHtml(item.name)}</td>
                    <td>${escapeHtml(item.code)}</td>
                    <td>${item.active ? renderStatusBadge('Ready').replace('Ready', 'Active') : renderStatusBadge('Cancelled').replace('Cancelled', 'Inactive')}</td>
                    <td>v${item.version}</td>
                    <td>
                      <div class="btn-group">
                        ${item.active ? `
                          <button type="button" class="btn btn-sm btn-secondary ref-edit-btn" data-id="${escapeHtml(item.id)}" aria-expanded="${isEditingRow ? 'true' : 'false'}">Edit</button>
                          <button type="button" class="btn btn-sm btn-danger ref-deact-btn" data-id="${escapeHtml(item.id)}">Deactivate</button>
                        ` : ''}
                        ${depPill}
                      </div>
                    </td>
                  </tr>
                  ${isEditingRow ? `
                    <tr class="inline-panel-row" data-inline-for="${escapeHtml(item.id)}">
                      <td colspan="6" class="inline-panel-cell">
                        ${this._renderForm(vm, meta, true)}
                      </td>
                    </tr>
                  ` : ''}
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
    this._bindEvents(vm);
    this._applyFocus(vm);
  }

  _renderForm(vm, meta, inline = false) {
    const item = vm.formMode === 'edit' ? vm.selectedItem : null;
    const idInvalid = vm.formField === 'id';
    const nameInvalid = vm.formField === 'name';
    const codeInvalid = vm.formField === 'code';

    return `
      <div class="${inline ? 'inline-panel' : 'editor-card'}" role="region" aria-labelledby="ref-form-heading">
        <div class="editor-header">
          <h3 id="ref-form-heading" tabindex="-1">${vm.formMode === 'create' ? `Add ${escapeHtml(meta.singular)}` : `Edit ${escapeHtml(meta.singular)}: ${escapeHtml(item?.id)}`}</h3>
          ${item ? `<span class="meta-chip">v${item.version}</span>` : ''}
        </div>
        ${vm.formError ? `<div class="alert alert-error" role="alert"><strong>Validation error${vm.formField ? ` (${escapeHtml(vm.formField)})` : ''}:</strong> ${escapeHtml(vm.formError)}</div>` : ''}
        <form id="ref-form" class="form-grid">
          <div class="field">
            <label for="ref-id">Identifier (ID)</label>
            <input id="ref-id" name="id" type="text" value="${escapeHtml(item ? item.id : '')}" ${vm.formMode === 'edit' ? 'readonly' : ''} placeholder="e.g., W-PED"${idInvalid ? ' aria-invalid="true"' : ''}>
          </div>
          <div class="field">
            <label for="ref-name">Display name</label>
            <input id="ref-name" name="name" type="text" value="${escapeHtml(item ? item.name : '')}" placeholder="e.g., Paediatric Ward"${nameInvalid ? ' aria-invalid="true"' : ''}>
          </div>
          <div class="field">
            <label for="ref-code">External code</label>
            <input id="ref-code" name="code" type="text" value="${escapeHtml(item ? item.code : '')}" placeholder="Optional code"${codeInvalid ? ' aria-invalid="true"' : ''}>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Save reference</button>
            <button type="button" id="ref-cancel-btn" class="btn btn-ghost">Cancel</button>
          </div>
        </form>
      </div>
    `;
  }

  _bindEvents(vm) {
    const tabs = Array.from(this.rootEl.querySelectorAll('.tab-strip [role="tab"]'));
    tabs.forEach((b, idx) => {
      b.addEventListener('click', () => this.controller.loadReferences(b.dataset.cat, this, true));
      b.addEventListener('keydown', (e) => {
        let nextIdx = null;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabs.length - 1;
        if (nextIdx !== null) {
          e.preventDefault();
          const nextCat = tabs[nextIdx].dataset.cat;
          this.controller.loadReferences(nextCat, this, true);
        }
      });
    });

    const addBtn = this.rootEl.querySelector('#ref-add-btn');
    if (addBtn) addBtn.addEventListener('click', () => this.controller.openRefForm('create', null, this));
    this.rootEl.querySelectorAll('.ref-edit-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.openRefForm('edit', b.dataset.id, this));
    });
    this.rootEl.querySelectorAll('.ref-deact-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.deactivateReference(b.dataset.id, this));
    });

    const form = this.rootEl.querySelector('#ref-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        this.controller.saveReference({ id: fd.get('id'), name: fd.get('name'), code: fd.get('code') }, this);
      });
    }
    const cancel = this.rootEl.querySelector('#ref-cancel-btn');
    if (cancel) cancel.addEventListener('click', () => this.controller.cancelRefForm(this));
  }

  _applyFocus(vm) {
    const ft = typeof this.controller.consumeRefFocusTarget === 'function' ? this.controller.consumeRefFocusTarget() : null;
    if (!ft) return;
    if (ft.type === 'tab') {
      focusAndReveal(this.rootEl.querySelector(`.tab-strip [role="tab"][data-cat="${ft.category}"]`));
    } else if (ft.type === 'ref-id') {
      focusAndReveal(this.rootEl.querySelector('#ref-id'));
    } else if (ft.type === 'ref-name') {
      focusAndReveal(this.rootEl.querySelector('#ref-name'));
    } else if (ft.type === 'add-btn') {
      focusAndReveal(this.rootEl.querySelector('#ref-add-btn'));
    } else if (ft.type === 'edit-btn') {
      focusAndReveal(this.rootEl.querySelector(`.ref-edit-btn[data-id="${ft.id}"]`));
    } else if (ft.type === 'saved') {
      const btn = this.rootEl.querySelector(`.ref-edit-btn[data-id="${ft.id}"]`);
      focusAndReveal(btn || this.rootEl.querySelector('.alert'));
    } else if (ft.type === 'banner') {
      focusAndReveal(this.rootEl.querySelector('.alert'));
    } else if (ft.type === 'form-error') {
      const map = { id: '#ref-id', name: '#ref-name', code: '#ref-code' };
      focusAndReveal(this.rootEl.querySelector(map[ft.field] || '#ref-id'));
    }
  }
}

export class SyncView {
  renderRunDetails({ run, connection, conflicts, rejected }) {
    const time = formatShortHospitalTime(run.completedAtUtc || run.startedAtUtc);
    return `<tr><td colspan="6">
      <section class="detail-card sync-history" aria-labelledby="run-title">
        <h3 id="run-title" tabindex="-1">${escapeHtml(run.runId)} &middot; ${escapeHtml(run.status)}</h3>
        <p>${escapeHtml(time)} ICT &middot; ${escapeHtml(connection?.name || 'Connection')} (${escapeHtml(run.connectionId)})</p>
        ${renderLabeledCounts(run)}
        ${run.errorMessage ? `<p><strong>Failure reason</strong> ${escapeHtml(run.errorMessage)}</p>` : ''}
        ${conflicts.map(c => `<p><strong>Conflict &middot; ${escapeHtml(c.entityType)} ${escapeHtml(c.entityId)}.${escapeHtml(c.field)}</strong><br>
          Incoming ${escapeHtml(c.incomingValue)} &middot; Local ${escapeHtml(c.currentValue)}<br>${escapeHtml(c.reason)}</p>`).join('')}
        ${rejected.map(e => `<p><strong>Rejected &middot; ${escapeHtml(e.eventKey)}</strong><br>${escapeHtml(e.reason)}</p>`).join('')}
        ${!conflicts.length && !rejected.length ? '<p>No event details recorded for this run.</p>' : ''}
        <button type="button" class="btn btn-sm btn-ghost" id="close-run">Close</button>
      </section>
    </td></tr>`;
  }

  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    if (vm.accessError) {
      this.rootEl.innerHTML = `
        <section class="panel" aria-labelledby="f06-sync-heading">
          <h2 id="f06-sync-heading">F06: Hospital System Synchronisation (UC-12)</h2>
          <div class="readonly-notice alert alert-error" role="alert">
            <p><strong>Hospital Administrator role required.</strong> Switch persona to <strong>Kiet SysAdmin (Hospital Administrator)</strong> in the Demo Harness to run hospital system synchronisation and inspect logs.</p>
            <p class="helper-text">${escapeHtml(vm.accessError)}</p>
          </div>
        </section>
      `;
      return;
    }

    const ov = vm.overview;
    const latest = ov.summaries[0] || null;
    const preservedOnFailure = Boolean(latest && !latest.lastSuccessUpdated);

    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f06-sync-heading">
        <div class="panel-header">
          <div>
            <h2 id="f06-sync-heading">F06: Hospital System Synchronisation (UC-12)</h2>
            <p class="subtitle">Authenticates before requesting records · Idempotent event deduplication · All times ICT (UTC+7)</p>
          </div>
          <button type="button" id="sync-start-btn" class="btn btn-primary">Start inbound sync</button>
        </div>

        ${renderBanner(vm.banner)}

        <div class="sync-status-grid" role="region" aria-label="Sync status and latest outcome">
          <div class="detail-card">
            <h3>Last Attempt</h3>
            ${!latest ? '<p class="helper-text">No sync runs executed yet in this session.</p>' : `
              <p>
                <strong>${escapeHtml(latest.runId)}</strong> ·
                ${latest.status === 'Completed' ? renderStatusBadge('Ready').replace('Ready', 'Completed') : renderStatusBadge('Out of service').replace('Out of service', escapeHtml(latest.status))}
              </p>
              <p class="helper-text">Completed: ${escapeHtml(formatShortHospitalTime(latest.completedAtUtc || latest.startedAtUtc))}</p>
              ${latest.errorMessage ? `<p class="helper-text">${escapeHtml(latest.errorMessage)}</p>` : ''}
              ${renderLabeledCounts(latest)}
            `}
          </div>

          <div class="detail-card">
            <h3>Last Successful Sync</h3>
            <p><strong>${escapeHtml(formatHospitalTime(ov.lastSyncSuccessUtc))}</strong></p>
            <p>
              ${preservedOnFailure
                ? `${renderStatusBadge('Cleaning').replace('Cleaning', 'Preserved')} <span class="helper-text">Previous last-success timestamp preserved after failed attempt.</span>`
                : `${renderStatusBadge('Ready').replace('Ready', 'Current')}`}
            </p>
          </div>
        </div>

        <div class="detail-card">
          <h3>Recent Sync Run Summaries</h3>
          ${ov.summaries.length === 0 ? '<p class="helper-text">No sync runs executed yet in this session.</p>' : `
            <div class="table-wrap" role="region" aria-label="Recent sync run summaries" tabindex="0">
              <table class="data-table sync-runs">
                <thead>
                  <tr><th>Run</th><th>Status</th><th>Time</th><th>Outcome Counts</th><th>Last-Success Updated?</th><th>Details</th></tr>
                </thead>
                <tbody>
                  ${ov.summaries.slice(0, 5).map((s) => `
                    <tr>
                      <td><strong>${escapeHtml(s.runId)}</strong></td>
                      <td>${escapeHtml(s.status)}</td>
                      <td>${escapeHtml(formatShortHospitalTime(s.completedAtUtc || s.startedAtUtc))}</td>
                      <td>${renderLabeledCounts(s)}</td>
                      <td data-label="Last success updated?">${s.lastSuccessUpdated ? 'Yes' : 'No (preserved)'}</td>
                      <td><button type="button" class="btn btn-sm btn-secondary" data-sync-run="${escapeHtml(s.runId)}"
                        aria-label="View details for ${escapeHtml(s.runId)}" aria-expanded="${vm.selectedRunId === s.runId}">View details</button></td>
                    </tr>
                    ${vm.details?.run.runId === s.runId ? this.renderRunDetails(vm.details) : ''}

                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>

        <div class="detail-card">
          <h3>Quarantined Conflicts &amp; Non-Authoritative Changes (${ov.conflicts.length})</h3>
          ${ov.conflicts.length === 0 ? '<p class="helper-text">No quarantined conflicts.</p>' : `
            <div class="table-wrap" role="region" aria-label="Quarantined conflicts" tabindex="0">
              <table class="data-table">
                <thead><tr><th>Conflict</th><th>Target</th><th>Incoming vs Local</th><th>Source</th><th>Reason</th></tr></thead>
                <tbody>
                  ${ov.conflicts.map((c) => `
                    <tr>
                      <td>${escapeHtml(c.conflictId)}</td>
                      <td>${escapeHtml(c.entityType)} ${escapeHtml(c.entityId)}.${escapeHtml(c.field)}</td>
                      <td>Incoming <strong>${escapeHtml(c.incomingValue)}</strong> vs Local <strong>${escapeHtml(c.currentValue)}</strong></td>
                      <td>${escapeHtml(c.sourceSystem)}</td>
                      <td>${escapeHtml(c.reason)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>

        <div class="detail-card">
          <h3>Rejected Inbound Events (${ov.rejectedEvents.length})</h3>
          ${ov.rejectedEvents.length === 0 ? '<p class="helper-text">No rejected inbound events.</p>' : `
            <ul class="compact-list">
              ${ov.rejectedEvents.map((e) => `<li><strong>${escapeHtml(e.eventKey)}</strong> (${escapeHtml(e.runId)}): ${escapeHtml(e.reason)}</li>`).join('')}
            </ul>
          `}
        </div>

        <div class="two-col">
          <div class="detail-card sync-audit">
            <h3>Committed Audit Trail (${vm.audits.length} recent)</h3>
            ${vm.audits.length === 0 ? '<p class="helper-text">No committed updates yet.</p>' : `
              <ul class="compact-list">
                ${vm.audits.map((a) => `<li><strong>${escapeHtml(a.auditId)}</strong> · ${escapeHtml(a.entityType)} ${escapeHtml(a.entityId)} by <code>${escapeHtml(a.actorId)}</code> at ${escapeHtml(formatShortHospitalTime(a.timestampUtc))}</li>`).join('')}
              </ul>
            `}
          </div>
          <div class="detail-card sync-failures">
            <h3>Security &amp; Failure Log (Separate from Committed Audit, ${vm.failureLogs.length})</h3>
            ${vm.failureLogs.length === 0 ? '<p class="helper-text">No security denials, validation rejections, or failures logged.</p>' : `
              <ul class="compact-list">
                ${vm.failureLogs.map((l) => `<li><strong>[${escapeHtml(l.category)}]</strong> ${escapeHtml(l.target)} - ${escapeHtml(l.detail)} (${escapeHtml(formatShortHospitalTime(l.timestampUtc))})</li>`).join('')}
              </ul>
            `}
          </div>
        </div>

        <details class="collapsible-card">
          <summary>Configured connection &amp; field-ownership policy (${ov.ownershipRules.length} rules)</summary>
          <div class="collapsible-body">
            ${ov.connections?.[0] ? `<p><strong>Gateway:</strong> ${escapeHtml(ov.connections[0].name)} (<code>${escapeHtml(ov.connections[0].connectionId)}</code>)</p>` : ''}
            <ul class="compact-list">
              ${ov.ownershipRules.map((r) => `<li><code>${escapeHtml(r.fieldPath)}</code> -> Owner: <strong>${escapeHtml(r.authoritativeOwner)}</strong> (v${r.version})</li>`).join('')}
            </ul>
          </div>
        </details>
      </section>
    `;

    this.rootEl.querySelectorAll('[data-sync-run]').forEach(button => {
      button.addEventListener('click', () => {
        this.controller.selectSyncRun(button.dataset.syncRun, this);
        this.rootEl.querySelector('#run-title')?.focus();
      });
    });
    this.rootEl.querySelector('#close-run')?.addEventListener('click', () => {
      this.controller.selectSyncRun(null, this);
      const buttons = this.rootEl.querySelectorAll('[data-sync-run]');
      Array.from(buttons).find(button => button.dataset.syncRun === vm.selectedRunId)?.focus();
    });
    const btn = this.rootEl.querySelector('#sync-start-btn');
    if (btn) btn.addEventListener('click', () => this.controller.startSync('CONN-HOSP-CORE', this));

    const ft = typeof this.controller.consumeSyncFocusTarget === 'function' ? this.controller.consumeSyncFocusTarget() : null;
    if (ft === 'banner') {
      focusAndReveal(this.rootEl.querySelector('.alert'));
    }
  }
}
