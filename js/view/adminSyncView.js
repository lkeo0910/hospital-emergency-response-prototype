/**
 * AdminView (UC-11) and SyncView (UC-12 + Audit/Failure Log inspection) for F06.
 */
import { escapeHtml, formatHospitalTime, renderBanner, renderStatusBadge } from './uiHelpers.js';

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
          <div class="alert alert-error" role="alert"><strong>Access denied:</strong> ${escapeHtml(vm.accessError)}</div>
        </section>
      `;
      return;
    }

    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f06-admin-heading">
        <div class="panel-header">
          <div>
            <h2 id="f06-admin-heading">F06: Knowledge-Level Data Administration (UC-11)</h2>
            <p class="subtitle">Manage shared classification categories · Deactivation is blocked if active operational records depend on the entry.</p>
          </div>
          <button type="button" id="ref-add-btn" class="btn btn-primary">Add ${escapeHtml(vm.category)}</button>
        </div>

        ${renderBanner(vm.banner)}

        <div class="tab-strip" role="tablist" aria-label="Reference categories">
          ${vm.categories.map((cat) => `
            <button type="button" role="tab" aria-selected="${vm.category === cat}" class="tab-btn ${vm.category === cat ? 'active' : ''}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>
          `).join('')}
        </div>

        <div class="table-wrap" role="region" aria-label="Reference entries" tabindex="0">
          <table class="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Code</th>
                <th>State</th>
                <th>Version</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${vm.items.map((item) => `
                <tr>
                  <td><strong>${escapeHtml(item.id)}</strong></td>
                  <td>${escapeHtml(item.name)}</td>
                  <td>${escapeHtml(item.code)}</td>
                  <td>${item.active ? renderStatusBadge('Ready').replace('Ready', 'Active') : renderStatusBadge('Cancelled').replace('Cancelled', 'Inactive')}</td>
                  <td>v${item.version}</td>
                  <td class="btn-group">
                    ${item.active ? `
                      <button type="button" class="btn btn-sm btn-secondary ref-edit-btn" data-id="${escapeHtml(item.id)}">Edit</button>
                      <button type="button" class="btn btn-sm btn-danger ref-deact-btn" data-id="${escapeHtml(item.id)}">Deactivate</button>
                    ` : '<span class="helper-text">Deactivated</span>'}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        ${vm.formMode ? this._renderForm(vm) : ''}
      </section>
    `;
    this._bindEvents(vm);
  }

  _renderForm(vm) {
    const item = vm.formMode === 'edit' ? vm.selectedItem : null;
    return `
      <div class="editor-card" role="region" aria-labelledby="ref-form-heading">
        <h3 id="ref-form-heading">${vm.formMode === 'create' ? `Add ${escapeHtml(vm.category)}` : `Edit ${escapeHtml(vm.category)}: ${escapeHtml(item?.id)}`}</h3>
        ${vm.formError ? `<div class="alert alert-error" role="alert"><strong>Validation error${vm.formField ? ` (${escapeHtml(vm.formField)})` : ''}:</strong> ${escapeHtml(vm.formError)}</div>` : ''}
        <form id="ref-form" class="form-grid">
          <div class="field">
            <label for="ref-id">Identifier (ID)</label>
            <input id="ref-id" name="id" type="text" value="${escapeHtml(item ? item.id : '')}" ${vm.formMode === 'edit' ? 'readonly' : ''} placeholder="e.g., W-PED">
          </div>
          <div class="field">
            <label for="ref-name">Display name</label>
            <input id="ref-name" name="name" type="text" value="${escapeHtml(item ? item.name : '')}" placeholder="e.g., Paediatric Ward">
          </div>
          <div class="field">
            <label for="ref-code">External code</label>
            <input id="ref-code" name="code" type="text" value="${escapeHtml(item ? item.code : '')}" placeholder="Optional code">
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Save reference</button>
            <button type="button" id="ref-cancel-btn" class="btn btn-ghost">Cancel</button>
          </div>
        </form>
      </div>
    `;
  }

  _bindEvents() {
    this.rootEl.querySelectorAll('.tab-btn').forEach((b) => {
      b.addEventListener('click', () => this.controller.loadReferences(b.dataset.cat, this));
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
}

export class SyncView {
  constructor(rootEl, controller) {
    this.rootEl = rootEl;
    this.controller = controller;
  }

  render(vm) {
    if (vm.accessError) {
      this.rootEl.innerHTML = `
        <section class="panel" aria-labelledby="f06-sync-heading">
          <h2 id="f06-sync-heading">F06: Hospital System Synchronisation (UC-12)</h2>
          <div class="alert alert-error" role="alert"><strong>Access denied:</strong> ${escapeHtml(vm.accessError)}</div>
        </section>
      `;
      return;
    }

    const ov = vm.overview;
    this.rootEl.innerHTML = `
      <section class="panel" aria-labelledby="f06-sync-heading">
        <div class="panel-header">
          <div>
            <h2 id="f06-sync-heading">F06: Hospital System Synchronisation (UC-12)</h2>
            <p class="subtitle">Last successful sync: <strong>${escapeHtml(formatHospitalTime(ov.lastSyncSuccessUtc))}</strong> · Authenticates before requesting records · Idempotent event deduplication.</p>
          </div>
          <button type="button" id="sync-start-btn" class="btn btn-primary">Start inbound sync</button>
        </div>

        ${renderBanner(vm.banner)}

        <div class="two-col">
          <div class="detail-card">
            <h3>Configured Connection &amp; Ownership Policy</h3>
            <p><strong>Gateway:</strong> ${escapeHtml(ov.connections[0].name)} (<code>${escapeHtml(ov.connections[0].connectionId)}</code>)</p>
            <ul class="compact-list">
              ${ov.ownershipRules.map((r) => `<li><code>${escapeHtml(r.fieldPath)}</code> → Owner: <strong>${escapeHtml(r.authoritativeOwner)}</strong> (v${r.version})</li>`).join('')}
            </ul>
          </div>

          <div class="detail-card">
            <h3>Recent Sync Run Summaries</h3>
            ${ov.summaries.length === 0 ? '<p class="helper-text">No sync runs executed yet in this session.</p>' : `
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr><th>Run</th><th>Status</th><th>Acc / Dup / Rej / Conf / Fail</th><th>Last-Success Updated?</th></tr>
                  </thead>
                  <tbody>
                    ${ov.summaries.slice(0, 5).map((s) => `
                      <tr>
                        <td><strong>${escapeHtml(s.runId)}</strong></td>
                        <td>${escapeHtml(s.status)}</td>
                        <td>${s.acceptedCount} / ${s.duplicateCount} / ${s.rejectedCount} / ${s.conflictCount} / ${s.failedCount}</td>
                        <td>${s.lastSuccessUpdated ? 'Yes' : 'No (preserved)'}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>
        </div>

        <div class="detail-card">
          <h3>Quarantined Conflicts &amp; Non-Authoritative Changes (${ov.conflicts.length})</h3>
          ${ov.conflicts.length === 0 ? '<p class="helper-text">No quarantined conflicts.</p>' : `
            <div class="table-wrap">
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
          <div class="detail-card">
            <h3>Committed Audit Trail (${vm.audits.length} recent)</h3>
            ${vm.audits.length === 0 ? '<p class="helper-text">No committed updates yet.</p>' : `
              <ul class="compact-list">
                ${vm.audits.map((a) => `<li><strong>${escapeHtml(a.auditId)}</strong> · ${escapeHtml(a.entityType)} ${escapeHtml(a.entityId)} by <code>${escapeHtml(a.actorId)}</code> at ${escapeHtml(formatHospitalTime(a.timestampUtc))}</li>`).join('')}
              </ul>
            `}
          </div>
          <div class="detail-card">
            <h3>Security &amp; Failure Log (Separate from Committed Audit, ${vm.failureLogs.length})</h3>
            ${vm.failureLogs.length === 0 ? '<p class="helper-text">No security denials, validation rejections, or failures logged.</p>' : `
              <ul class="compact-list">
                ${vm.failureLogs.map((l) => `<li><strong>[${escapeHtml(l.category)}]</strong> ${escapeHtml(l.target)} - ${escapeHtml(l.detail)}</li>`).join('')}
              </ul>
            `}
          </div>
        </div>
      </section>
    `;

    const btn = this.rootEl.querySelector('#sync-start-btn');
    if (btn) btn.addEventListener('click', () => this.controller.startSync('CONN-HOSP-CORE', this));
  }
}
