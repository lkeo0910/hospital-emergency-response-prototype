# Hospital Emergency Response - Milestone 2 Interactive Prototype

**Project:** Topic 4, Hospital Emergency Response  
**Team:** SGS-Group2, Team 01 (Dao Hieu Phong / Andy, Tran Si Anh Khoi, Hoang Duc Anh Kiet)  
**Architecture:** Layered Architecture + Model–View–Controller (MVC) + External Service Adapters + Unit of Work / Repository

---

## 1. Running the Prototype

### Option 1 - Direct Browser Launch (Recommended)
Double-click `prototype/index.html` in any browser (works directly via `file://`, with all modules bundled into `js/app.bundle.js` so no local server is required).

### Option 2 - Local HTTP Server & Automated ES6 Test Suite
The modular ES6 source files (`js/model/*`, `js/controller/*`, `js/view/*`, `js/adapters/*`, `js/main.js`) and the automated test runner (`tests/test-runner.html`) require an HTTP server because `<script type="module">` is blocked over `file://`:

#### PowerShell (Built-in on Windows, zero installs)
```powershell
cd prototype
powershell -ExecutionPolicy Bypass -File .\start-prototype.ps1 -Port 8085
```
Then open `http://127.0.0.1:8085/` or `http://127.0.0.1:8085/tests/test-runner.html` in any modern browser.

#### Python
```bash
cd prototype
python -m http.server 8085
```
Then open `http://127.0.0.1:8085/tests/test-runner.html` to run the automated ES6 test suite.

---

## 2. Code Structure & MVC Mapping

- `js/model/entities.js`: Domain entities (`Bed`, `HospitalStay`, `StaffingLevel`, `Equipment`, `ReferenceItem`, `DashboardConfig`, `SavedReportView`, `UserSession`, `AuditEntry`, `FailureLogEntry`, `SyncEvent`, `SyncRunSummary`, `SyncConflictRecord`) and typed exceptions.
- `js/model/validationRules.js`: Proposed state transitions and constraints from A1 Sections 3.1.5, 3.2.5, 3.3.4, and 3.4.5.
- `js/model/authService.js`: `PermissionPolicy`, `AuthGuard`, `AuditService`, and `SecurityFailureLogger` (keeping committed audit history separate from failure/security logs).
- `js/model/unitOfWork.js` & `js/model/repositories.js`: Atomic transactional `UnitOfWork` and domain repositories.
- `js/model/services.js`, `reportingService.js`, `syncService.js`: Application services implementing UC-01 through UC-12.
- `js/adapters/powerBiAdapter.js` & `hospitalSyncAdapter.js`: Adapter Pattern isolating external Power BI and Hospital ADT/Bed/Asset feeds.
- `js/controller/*.js`: MVC controllers (`BedController`, `DischargeController`, `StaffingController`, `EquipmentController`, `ReportingController`, `AdminController`).
- `js/view/*.js`: Accessible, responsive MVC views (`BedView`, `DischargeView`, `StaffingView`, `EquipmentView`, `DashboardView`, `CustomiseView`, `AdminView`, `SyncView`, `DemoPanelView`).

---

## 3. Prototype Scope & Explicit Limitations

1. **Demonstration Persona Selector:** `DemoPanelView` simulates user roles and ward/department scopes in-browser. It is a **demonstration facility**, not production authentication or server-side security (NFR-04/NFR-05).
2. **Simulated External Services:** `PowerBIAdapter` and `HospitalSyncAdapter` return deterministic simulated payloads and fault injections rather than connecting to live hospital systems or a live Power BI tenant.
3. **In-Memory Synthetic Store:** Data resets on page reload or via the **Reset dataset** button. Production persistence, TLS 1.2+, 90-day audit retention, 99.5% availability, and backup recovery (NFR-01 to NFR-08) are design targets, not proven by client-side mock execution.
4. **Proposed Rules Pending Validation:** State transitions (3.1.5, 3.2.5, 3.4.5), bed-list freshness limit (unresolved in A1), role specialisations (2.3), and interface field-ownership rules (3.6.5) remain pending stakeholder validation.
