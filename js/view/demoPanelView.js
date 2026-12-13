/**
 * DemoPanelView: Strictly separated demonstration & deterministic fault-injection controls.
 * Clearly labelled as a test harness (NOT production authentication or clinical workflow).
 * Controls are dynamically scoped to the active functional route (F01–F06).
 */
import { DEMO_PERSONAS } from '../model/seedData.js';
import { escapeHtml } from './uiHelpers.js';

const ROUTE_SCOPES = {
  beds: {
    label: 'F01 Beds',
    selects: ['bedFreshness'],
    toggles: ['delay', 'bedOutage', 'persistFail', 'conflict', 'invalidOpts'],
  },
  discharges: {
    label: 'F02 Discharges',
    selects: [],
    toggles: ['delay', 'disOutage', 'persistFail', 'conflict'],
  },
  staffing: {
    label: 'F03 Staffing',
    selects: [],
    toggles: ['delay', 'stfOutage', 'persistFail', 'conflict'],
  },
  equipment: {
    label: 'F04 Equipment',
    selects: [],
    toggles: ['delay', 'eqOutage', 'persistFail', 'conflict', 'invalidOpts'],
  },
  dashboard: {
    label: 'F05 Dashboard',
    selects: [],
    toggles: ['delay', 'pbiOutage', 'pbiDelay'],
  },
  customise: {
    label: 'F05 Customise',
    selects: [],
    toggles: ['delay', 'pbiOutage', 'savedViews'],
  },
  admin: {
    label: 'F06 Reference Admin',
    selects: [],
    toggles: ['delay', 'persistFail'],
  },
  sync: {
    label: 'F06 System Sync',
    selects: ['syncScenario'],
    toggles: ['delay'],
  },
};

const TOGGLE_DEFS = {
  delay: {
    id: 'sim-delay',
    label: 'Simulate loading (350ms)',
    isChecked: (cfg) => cfg.loadingDelayMs > 0,
    onChange: (cfg, v) => { cfg.loadingDelayMs = v ? 350 : 0; },
  },
  bedOutage: {
    id: 'sim-bed-outage',
    label: 'Bed source outage',
    isChecked: (cfg) => cfg.failBedRetrieval,
    onChange: (cfg, v) => { cfg.failBedRetrieval = v; },
  },
  disOutage: {
    id: 'sim-dis-outage',
    label: 'Discharge source outage',
    isChecked: (cfg) => cfg.failDischargeRetrieval,
    onChange: (cfg, v) => { cfg.failDischargeRetrieval = v; },
  },
  stfOutage: {
    id: 'sim-stf-outage',
    label: 'Staffing source outage',
    isChecked: (cfg) => cfg.failStaffingRetrieval,
    onChange: (cfg, v) => { cfg.failStaffingRetrieval = v; },
  },
  eqOutage: {
    id: 'sim-eq-outage',
    label: 'Equipment source outage',
    isChecked: (cfg) => cfg.failEquipmentRetrieval,
    onChange: (cfg, v) => { cfg.failEquipmentRetrieval = v; },
  },
  pbiOutage: {
    id: 'sim-pbi-outage',
    label: 'Power BI outage',
    isChecked: (cfg) => cfg.failPowerBI,
    onChange: (cfg, v) => { cfg.failPowerBI = v; },
  },
  pbiDelay: {
    id: 'sim-pbi-delay',
    label: 'Dashboard >60s stale (NFR-03)',
    isChecked: (cfg) => cfg.delayDashboardData,
    onChange: (cfg, v) => { cfg.delayDashboardData = v; },
  },
  persistFail: {
    id: 'sim-persist-fail',
    label: 'Fail next save (rollback)',
    isChecked: (cfg) => cfg.failNextPersistence,
    onChange: (cfg, v) => { cfg.failNextPersistence = v; },
  },
  conflict: {
    id: 'sim-conflict',
    label: 'Inject version conflict on next save',
    isChecked: (cfg) => cfg.injectConcurrencyConflict,
    onChange: (cfg, v) => { cfg.injectConcurrencyConflict = v; },
  },
  savedViews: {
    id: 'sim-saved-views',
    label: 'Enable personal saved views (Should)',
    isChecked: (cfg) => cfg.personalViewsEnabled,
    onChange: (cfg, v) => { cfg.personalViewsEnabled = v; },
  },
  invalidOpts: {
    id: 'sim-invalid-opts',
    label: 'Expose invalid test codes in editor (A1 negative tests)',
    isChecked: (cfg) => Boolean(cfg.exposeInvalidTestOptions),
    onChange: (cfg, v) => { cfg.exposeInvalidTestOptions = v; },
  },
};

export class DemoPanelView {
  constructor(rootEl, { simConfig, getSession, getRoute, onPersonaChange, onSimChange, onReset, onInspectOutOfScopeDischarge }) {
    this.rootEl = rootEl;
    this.simConfig = simConfig;
    this.getSession = getSession;
    this.getRoute = getRoute || (() => 'beds');
    this.onPersonaChange = onPersonaChange;
    this.onSimChange = onSimChange;
    this.onReset = onReset;
    this.onInspectOutOfScopeDischarge = onInspectOutOfScopeDischarge;
    this.collapsed = true;
  }

  render() {
    const current = this.getSession();
    const route = this.getRoute();
    const scope = ROUTE_SCOPES[route] || ROUTE_SCOPES.beds;
    const isDischarges = route === 'discharges';
    const isAndyWardLead = current.userId === 'usr-ward-ed-icu';

    const bedFreshnessHtml = scope.selects.includes('bedFreshness') ? `
      <div class="field">
        <label for="demo-bed-freshness">F01 Bed freshness mode</label>
        <select id="demo-bed-freshness">
          <option value="normal"${this.simConfig.bedFreshnessMode === 'normal' ? ' selected' : ''}>Normal (recorded / B-401 unknown)</option>
          <option value="stale"${this.simConfig.bedFreshnessMode === 'stale' ? ' selected' : ''}>Simulate stale bed data</option>
          <option value="unknown"${this.simConfig.bedFreshnessMode === 'unknown' ? ' selected' : ''}>Simulate unknown update times</option>
        </select>
      </div>
    ` : '';

    const syncScenarioHtml = scope.selects.includes('syncScenario') ? `
      <div class="field">
        <label for="demo-sync-scenario">UC-12 Sync scenario</label>
        <select id="demo-sync-scenario">
          <option value="mixed"${this.simConfig.syncScenario === 'mixed' ? ' selected' : ''}>Mixed valid + conflict + invalid + duplicate</option>
          <option value="auth-fail"${this.simConfig.syncScenario === 'auth-fail' ? ' selected' : ''}>Connection auth failure (FR-45)</option>
          <option value="retrieval-interrupted"${this.simConfig.syncScenario === 'retrieval-interrupted' ? ' selected' : ''}>Retrieval interrupted (FR-48)</option>
          <option value="commit-fail"${this.simConfig.syncScenario === 'commit-fail' ? ' selected' : ''}>Commit failure / rollback (FR-48)</option>
        </select>
      </div>
    ` : '';

    const f02OutOfScopeHtml = isDischarges ? `
      <div class="field demo-action-field">
        <span class="field-label">UC-03 Out-of-scope check</span>
        <div class="demo-action-row">
          <button type="button" id="demo-f02-denied-btn" class="btn btn-sm btn-secondary"${isAndyWardLead ? '' : ' disabled'}>
            Test out-of-scope discharge access
          </button>
          <span class="demo-note" id="demo-f02-denied-hint">
            ${isAndyWardLead
              ? 'Attempts to inspect General Ward (W-GEN) stay ST-2003 using Andy\'s active session.'
              : 'Select Andy Ward Lead (ED &amp; ICU) to enable this out-of-scope access check.'}
          </span>
        </div>
      </div>
    ` : '';

    const togglesHtml = scope.toggles.map((key) => {
      const def = TOGGLE_DEFS[key];
      const checked = def.isChecked(this.simConfig) ? 'checked' : '';
      return `<label class="checkbox-row"><input type="checkbox" id="${def.id}" ${checked}><span>${escapeHtml(def.label)}</span></label>`;
    }).join('');

    this.rootEl.innerHTML = `
      <aside class="demo-harness" aria-label="Demonstration Simulation Controls">
        <div class="demo-header">
          <div>
            <strong>DEMO &amp; TEST HARNESS (Non-production simulation controls)</strong>
            <span class="badge badge-neutral" id="demo-scope-badge">Scope: ${escapeHtml(scope.label)}</span>
            <span class="demo-note">Persona switching simulates roles for A2 demonstration; it is not production authentication or server-side security.</span>
          </div>
          <div class="btn-group">
            <button type="button" id="demo-reset-btn" class="btn btn-sm btn-secondary">Reset dataset</button>
            <button type="button" id="demo-toggle-btn" class="btn btn-sm btn-ghost" aria-expanded="${!this.collapsed}">
              ${this.collapsed ? 'Show controls' : 'Hide controls'}
            </button>
          </div>
        </div>

        ${this.collapsed ? '' : `
          <div class="demo-grid">
            <div class="field">
              <label for="demo-persona-select">Active demo persona</label>
              <div class="persona-picker">
                <select id="demo-persona-select">
                ${DEMO_PERSONAS.map((p) => `<option value="${escapeHtml(p.userId)}"${p.userId === current.userId ? ' selected' : ''}>${escapeHtml(p.displayName)}</option>`).join('')}
              </select>
                <span aria-hidden="true">${escapeHtml(current.displayName)}</span>
              </div>
            </div>
            ${bedFreshnessHtml}
            ${syncScenarioHtml}
            ${f02OutOfScopeHtml}
            <div class="demo-toggles">
              ${togglesHtml}
            </div>
          </div>
        `}
      </aside>
    `;

    this._bindEvents(scope);
  }

  _bindEvents(scope) {
    this.rootEl.querySelector('#demo-toggle-btn').addEventListener('click', () => {
      this.collapsed = !this.collapsed;
      this.render();
    });
    this.rootEl.querySelector('#demo-reset-btn').addEventListener('click', () => this.onReset());

    const personaSel = this.rootEl.querySelector('#demo-persona-select');
    if (personaSel) {
      personaSel.addEventListener('change', (e) => this.onPersonaChange(e.target.value));
    }
    const bedFresh = this.rootEl.querySelector('#demo-bed-freshness');
    if (bedFresh) {
      bedFresh.addEventListener('change', (e) => {
        this.simConfig.bedFreshnessMode = e.target.value;
        this.onSimChange();
      });
    }
    const syncSel = this.rootEl.querySelector('#demo-sync-scenario');
    if (syncSel) {
      syncSel.addEventListener('change', (e) => {
        this.simConfig.syncScenario = e.target.value;
        this.onSimChange();
      });
    }

    const deniedBtn = this.rootEl.querySelector('#demo-f02-denied-btn');
    if (deniedBtn && this.onInspectOutOfScopeDischarge) {
      deniedBtn.addEventListener('click', () => {
        if (!deniedBtn.disabled) {
          this.onInspectOutOfScopeDischarge();
        }
      });
    }

    scope.toggles.forEach((key) => {
      const def = TOGGLE_DEFS[key];
      const el = this.rootEl.querySelector(`#${def.id}`);
      if (el) {
        el.addEventListener('change', (e) => {
          def.onChange(this.simConfig, e.target.checked);
          this.onSimChange();
        });
      }
    });
  }
}
