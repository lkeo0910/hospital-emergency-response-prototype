/**
 * Application Composition Root (MVC + Layered Services + External Adapters).
 * Exports createHospitalApp() so both the browser UI and automated tests use identical wiring.
 */
import { createInitialSeed, DEMO_PERSONAS } from './model/seedData.js';
import { AuditService, AuthGuard, PermissionPolicy, SecurityFailureLogger } from './model/authService.js';
import { UnitOfWork } from './model/unitOfWork.js';
import {
  BedRepository,
  DischargeRepository,
  EquipmentRepository,
  ReferenceRepository,
  ReportingRepository,
  StaffingRepository,
  SyncRepository,
} from './model/repositories.js';
import {
  BedService,
  DischargeService,
  EquipmentService,
  ReferenceAdminService,
  StaffingService,
} from './model/services.js';
import { ReportingService } from './model/reportingService.js';
import { SynchronisationService } from './model/syncService.js';
import { PowerBIAdapter } from './adapters/powerBiAdapter.js';
import { HospitalSyncAdapter } from './adapters/hospitalSyncAdapter.js';

import { BedController } from './controller/bedController.js';
import { DischargeController } from './controller/dischargeController.js';
import { StaffingController } from './controller/staffingController.js';
import { EquipmentController } from './controller/equipmentController.js';
import { ReportingController } from './controller/reportingController.js';
import { AdminController } from './controller/adminController.js';

import { BedView } from './view/bedView.js';
import { DischargeView } from './view/dischargeView.js';
import { StaffingView } from './view/staffingView.js';
import { EquipmentView } from './view/equipmentView.js';
import { CustomiseView, DashboardView } from './view/reportingView.js';
import { AdminView, SyncView } from './view/adminSyncView.js';
import { DemoPanelView } from './view/demoPanelView.js';

export function createHospitalApp(initialPersonaId = DEMO_PERSONAS[4].userId) {
  const store = createInitialSeed();
  const simConfig = {
    loadingDelayMs: 0,
    bedFreshnessMode: 'normal',
    failBedRetrieval: false,
    failDischargeRetrieval: false,
    failStaffingRetrieval: false,
    failEquipmentRetrieval: false,
    failPowerBI: false,
    delayDashboardData: false,
    emptyDashboardData: false,
    failNextPersistence: false,
    injectConcurrencyConflict: false,
    personalViewsEnabled: true,
    exposeInvalidTestOptions: false,
    syncScenario: 'mixed',
  };

  let currentSession = DEMO_PERSONAS.find((p) => p.userId === initialPersonaId) || DEMO_PERSONAS[0];
  const getSession = () => currentSession;
  const setSessionById = (userId) => {
    const found = DEMO_PERSONAS.find((p) => p.userId === userId);
    if (found) currentSession = found;
    return currentSession;
  };
  const simDelay = () => (simConfig.loadingDelayMs > 0 ? new Promise((r) => setTimeout(r, simConfig.loadingDelayMs)) : Promise.resolve());

  // Cross-cutting security, audit & transaction
  const policy = new PermissionPolicy();
  const failureLogger = new SecurityFailureLogger(store);
  const authGuard = new AuthGuard(policy, failureLogger);
  const auditService = new AuditService(store);
  const unitOfWork = new UnitOfWork(store, simConfig, failureLogger);

  // Repositories
  const bedRepo = new BedRepository(store);
  const dischargeRepo = new DischargeRepository(store);
  const staffingRepo = new StaffingRepository(store);
  const equipRepo = new EquipmentRepository(store);
  const refRepo = new ReferenceRepository(store);
  const reportingRepo = new ReportingRepository(store);
  const syncRepo = new SyncRepository(store);

  // Adapters
  const powerBiAdapter = new PowerBIAdapter(simConfig);
  const syncAdapter = new HospitalSyncAdapter(simConfig);

  // Application Services
  const bedService = new BedService({ bedRepo, refRepo, authGuard, policy, unitOfWork, auditService, failureLogger, simConfig });
  const dischargeService = new DischargeService({ dischargeRepo, authGuard, policy, unitOfWork, auditService, failureLogger, simConfig });
  const staffingService = new StaffingService({ staffingRepo, refRepo, authGuard, policy, unitOfWork, auditService, failureLogger, simConfig });
  const equipmentService = new EquipmentService({ equipRepo, refRepo, authGuard, unitOfWork, auditService, failureLogger, simConfig });
  const reportingService = new ReportingService({ bedRepo, dischargeRepo, staffingRepo, equipRepo, reportingRepo, powerBiAdapter, authGuard, policy, unitOfWork, auditService, failureLogger, simConfig });
  const refAdminService = new ReferenceAdminService({ refRepo, bedRepo, staffingRepo, equipRepo, authGuard, unitOfWork, auditService, failureLogger });
  const syncService = new SynchronisationService({ syncRepo, bedRepo, dischargeRepo, syncAdapter, authGuard, unitOfWork, auditService, failureLogger, simConfig });

  // Controllers
  const controllers = {
    bed: new BedController({ bedService, refRepo, policy, getSession, simDelay }),
    discharge: new DischargeController({ dischargeService, refRepo, policy, getSession, simDelay }),
    staffing: new StaffingController({ staffingService, refRepo, policy, getSession, simDelay }),
    equipment: new EquipmentController({ equipmentService, refRepo, policy, getSession, simDelay }),
    reporting: new ReportingController({ reportingService, refRepo, policy, getSession, simDelay }),
    admin: new AdminController({ refAdminService, syncService, policy, getSession, store }),
  };

  return {
    store,
    simConfig,
    getSession,
    setSessionById,
    services: { bedService, dischargeService, staffingService, equipmentService, reportingService, refAdminService, syncService },
    controllers,
    reset() {
      const fresh = createInitialSeed();
      Object.keys(fresh).forEach((k) => { store[k] = fresh[k]; });
      simConfig.failBedRetrieval = false;
      simConfig.failDischargeRetrieval = false;
      simConfig.failStaffingRetrieval = false;
      simConfig.failEquipmentRetrieval = false;
      simConfig.failPowerBI = false;
      simConfig.delayDashboardData = false;
      simConfig.emptyDashboardData = false;
      simConfig.failNextPersistence = false;
      simConfig.injectConcurrencyConflict = false;
      simConfig.bedFreshnessMode = 'normal';
      simConfig.exposeInvalidTestOptions = false;
      simConfig.syncScenario = 'mixed';
    },
  };
}

// Browser bootstrap when loaded in index.html
if (typeof document !== 'undefined' && document.getElementById('main-view')) {
  const app = createHospitalApp('usr-ward-ed-icu');
  window.__HOSPITAL_APP__ = app;

  const mainRoot = document.getElementById('main-view');
  const demoRoot = document.getElementById('demo-panel-root');
  const userPill = document.getElementById('active-user-pill');

  const views = {
    beds: new BedView(mainRoot, app.controllers.bed),
    discharges: new DischargeView(mainRoot, app.controllers.discharge),
    staffing: new StaffingView(mainRoot, app.controllers.staffing),
    equipment: new EquipmentView(mainRoot, app.controllers.equipment),
    dashboard: new DashboardView(mainRoot, app.controllers.reporting),
    customise: new CustomiseView(mainRoot, app.controllers.reporting),
    admin: new AdminView(mainRoot, app.controllers.admin),
    sync: new SyncView(mainRoot, app.controllers.admin),
  };

  let activeRoute = 'beds';

  function updateUserHeader() {
    const s = app.getSession();
    userPill.innerHTML = `<strong>${s.displayName}</strong> · Role: <code>${s.role}</code>`;
  }

  async function navigate(route, resetScreen = false) {
    if (route !== activeRoute || resetScreen) {
      // Invalidate delayed reads and discard drafts without touching the data store.
      Object.values(app.controllers).forEach(controller => controller.resetScreen());
    }
    activeRoute = route;
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      const isActive = btn.dataset.route === route;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    });
    demoPanel.render();

    if (route === 'beds') return app.controllers.bed.loadBeds(undefined, views.beds);
    if (route === 'discharges') return app.controllers.discharge.loadDischarges(undefined, views.discharges);
    if (route === 'staffing') return app.controllers.staffing.loadStaffing(undefined, views.staffing);
    if (route === 'equipment') return app.controllers.equipment.loadEquipment(undefined, views.equipment);
    if (route === 'dashboard') return app.controllers.reporting.loadDashboard(undefined, views.dashboard);
    if (route === 'customise') return app.controllers.reporting.openCustomise(views.customise);
    if (route === 'admin') return app.controllers.admin.loadReferences(undefined, views.admin);
    if (route === 'sync') return app.controllers.admin.loadSync(views.sync);
  }

  const demoPanel = new DemoPanelView(demoRoot, {
    simConfig: app.simConfig,
    getSession: app.getSession,
    getRoute: () => activeRoute,
    onPersonaChange(userId) {
      app.setSessionById(userId);
      updateUserHeader();
      navigate(activeRoute, true);
    },
    onSimChange() {
      navigate(activeRoute);
    },
    onReset() {
      app.reset();
      navigate(activeRoute, true);
    },
    onInspectOutOfScopeDischarge() {
      app.controllers.discharge.inspectStay('ST-2003', views.discharges);
    },
  });

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  updateUserHeader();
  demoPanel.render();

  (async () => {
    const params = new URLSearchParams(window.location.search);
    const scene = params.get('scene');
    if (scene === 'f01-conflict') {
      app.setSessionById('usr-ward-ed-icu');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('beds');
      app.controllers.bed.openEditor('B-102', views.beds);
      app.simConfig.injectConcurrencyConflict = true;
      app.controllers.bed.submitStatus('B-102', 'Cleaning', 'Patient departed', 2, views.beds);
    } else if (scene === 'f01-mobile') {
      app.setSessionById('usr-ward-ed-icu');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('beds');
      app.controllers.bed.openEditor('B-101', views.beds);
      window.scrollTo(0, 0);
    } else if (scene === 'f02-edit') {
      app.setSessionById('usr-ward-ed-icu');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('discharges');
      app.controllers.discharge.openEditor('ST-2002', views.discharges);
    } else if (scene === 'f03-staff') {
      app.setSessionById('usr-coord-staff');
      updateUserHeader();
      activeRoute = 'staffing';
      demoPanel.collapsed = true;
      demoPanel.render();
      await app.controllers.staffing.loadStaffing({ departmentId: 'D-ED', roleId: 'ALL', shiftId: 'ALL' }, views.staffing);
      document.querySelectorAll('.nav-btn').forEach((btn) => {
        const isActive = btn.dataset.route === 'staffing';
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-current', isActive ? 'page' : 'false');
      });
      app.controllers.staffing.openEditor('D-ED', 'ROLE-RT', 'SH-AM', views.staffing);
    } else if (scene === 'f04-equip') {
      app.setSessionById('usr-coord-equip');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('equipment');
      app.controllers.equipment.openEditor('EQ-D01', views.equipment);
      app.controllers.equipment.submitUpdate('EQ-D01', {
        locationId: 'LOC-BIOMED',
        condition: 'Operational',
        availability: 'Available',
        reason: 'Attempting prohibited Out of service -> Operational',
      }, 1, views.equipment);
    } else if (scene === 'f05-dash-stale') {
      app.setSessionById('usr-staff-01');
      app.simConfig.delayDashboardData = true;
      updateUserHeader();
      demoPanel.collapsed = false;
      demoPanel.render();
      await navigate('dashboard');
    } else if (scene === 'f05-customise') {
      app.setSessionById('usr-rep-restricted');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('customise');
      app.controllers.reporting.previewReport({
        metrics: ['readyBeds', 'staffingTotal', 'operationalEquip'],
        departmentIds: ['D-ED', 'D-ICU'],
        layout: 'grid',
        period: '24h',
      }, views.customise);
    } else if (scene === 'f06-admin-dep') {
      app.setSessionById('usr-admin-01');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('admin');
      app.controllers.admin.deactivateReference('W-ICU', views.admin);
    } else if (scene === 'f06-sync') {
      app.setSessionById('usr-admin-01');
      updateUserHeader();
      demoPanel.collapsed = false;
      demoPanel.render();
      await navigate('sync');
      app.controllers.admin.startSync('CONN-HOSP-CORE', views.sync);
    } else if (scene === 'f01-empty') {
      app.setSessionById('usr-ward-ed-icu');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await app.controllers.bed.loadBeds({ wardId: 'W-ICU', category: 'Trauma' }, views.beds);
    } else if (scene === 'f01-loading') {
      app.setSessionById('usr-ward-ed-icu');
      app.simConfig.loadingDelayMs = 60000;
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      navigate('beds');
    } else if (scene === 'f02-denied') {
      app.setSessionById('usr-ward-ed-icu');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('discharges');
      app.controllers.discharge.inspectStay('ST-2003', views.discharges);
    } else if (scene === 'f03-invalid') {
      app.setSessionById('usr-coord-staff');
      updateUserHeader();
      activeRoute = 'staffing';
      demoPanel.collapsed = true;
      demoPanel.render();
      await app.controllers.staffing.loadStaffing({ departmentId: 'D-ED', roleId: 'ALL', shiftId: 'ALL' }, views.staffing);
      document.querySelectorAll('.nav-btn').forEach((btn) => {
        const isActive = btn.dataset.route === 'staffing';
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-current', isActive ? 'page' : 'false');
      });
      app.controllers.staffing.openEditor('D-ED', 'ROLE-RN', 'SH-AM', views.staffing);
      app.controllers.staffing.submitCount('D-ED', 'ROLE-RN', 'SH-AM', '-1', 1, views.staffing);
    } else if (scene === 'f04-savefail') {
      app.setSessionById('usr-coord-equip');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('equipment');
      app.controllers.equipment.openEditor('EQ-V02', views.equipment);
      app.simConfig.failNextPersistence = true;
      app.controllers.equipment.submitUpdate('EQ-V02', {
        locationId: 'LOC-ICU-A',
        condition: 'Operational',
        availability: 'Available',
        reason: 'Signed biomedical clearance #44',
      }, 1, views.equipment);
    } else if (scene === 'f02-cancel') {
      app.setSessionById('usr-ward-ed-icu');
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('discharges');
      app.controllers.discharge.openEditor('ST-2002', views.discharges);
      app.controllers.discharge.cancelEditor(views.discharges);
    } else if (scene === 'f05-pbi-fail') {
      app.setSessionById('usr-staff-01');
      app.simConfig.failPowerBI = true;
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('dashboard');
    } else if (scene === 'f06-sync-fail') {
      app.setSessionById('usr-admin-01');
      app.simConfig.syncScenario = 'commit-fail';
      updateUserHeader();
      demoPanel.collapsed = true;
      demoPanel.render();
      await navigate('sync');
      app.controllers.admin.startSync('CONN-HOSP-CORE', views.sync);
    } else {
      await navigate('beds');
    }
  })();
}
