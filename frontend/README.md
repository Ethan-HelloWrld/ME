# DEE-Go: professor demonstration frontend

DEE-Go is a logistics operations workspace for following parcels from booking and warehouse intake through courier dispatch, delivery and incident recovery. This release is intended for a university demonstration and includes two clearly separated modes: **Demo Mode** (also called Mock Mode), which runs synthetic operations entirely in the browser, and **Real Mode**, which connects the completed Phase 1 gateway authentication and shipment reads.

## Start the professor presentation

Use Node.js 22.12+ (tested with Node 24) and npm. Download the `frontend-shipments-ux` branch, extract it, and open a terminal in its `frontend` directory. A fresh download needs the installation command below once; do not copy `node_modules` from another computer. This repository tracks `bun.lock`, not an npm lockfile, so **`npm ci` is not supported**. The existing npm peer-version conflict needs `--legacy-peer-deps`; `--no-package-lock` preserves the repository's package-manager setup. No backend, Docker, database, API key or real account is required for Demo Mode.

PowerShell:

```powershell
npm install --legacy-peer-deps --no-package-lock
$env:VITE_USE_MOCK_API = 'true'
$env:VITE_MAP_PROVIDER = 'simulated'
npm run dev -- --host 127.0.0.1 --port 3000
```

macOS/Linux:

```sh
npm install --legacy-peer-deps --no-package-lock
VITE_USE_MOCK_API=true VITE_MAP_PROVIDER=simulated npm run dev -- --host 127.0.0.1 --port 3000
```

Open the local URL Vite prints (normally `http://127.0.0.1:3000`). If the port is busy, Vite may select another. Internet is needed to install packages initially; external fonts are optional and have system-font fallbacks. Keep `VITE_MAP_PROVIDER=simulated` for the presentation: no online map service is needed.

If using the repository's Bun toolchain instead, `bun install --frozen-lockfile` uses the checked-in lockfile. The npm fallback resolves the existing package.json version ranges and is not a frozen installation. This release review did not install or update dependencies. To restart, press **Ctrl+C** in the frontend terminal, set the desired mode and run the same dev command again. Restart after changing mode or environment settings.

**Demo records are fictional and must never be used as production data.** Do not copy localStorage records into backend databases or replace Real Mode results with demo records.

### Synthetic demo accounts and roles

Choose an account directly on the **Demo accounts** tab. These are public fictional identities, not backend accounts or real credentials. Demo login accepts any non-empty passphrase; it is simulated, not secure authentication. Receiver tracking is a separate restricted experience, not a manager account.

| Name | Demo email | Role |
|---|---|---|
| Nadia Al-Mansoor | `ops@saharadeliveries.demo` | Manager, recommended presenter |
| Samir Haddad | `dispatch@saharadeliveries.demo` | Manager, Harborfront |
| Mateo Cruz | `mateo@saharadeliveries.demo` | Courier |
| Amara Okafor | `amara@saharadeliveries.demo` | Courier |
| Elena Vance | `elena@saharadeliveries.demo` | Courier |

### Professor journey, in presentation order

1. Choose **Nadia Al-Mansoor**. Explain Dashboard, the delivery-process navigation, map legend and clickable shipment summaries.
2. Open **Shipments**, inspect a parcel, then use **Process in Warehouse**. For a Created parcel, choose **Scan into Warehouse → Confirm intake**, then **Sort & Stage in Bay → Confirm sorting**.
3. Use **Continue to Fleet & Routes**. Inspect couriers and route stops. Open **Plan & Assign Route**, select eligible parcels, then **Review & Assign Route to Courier → Confirm Assignment**.
4. For the reproducible end-to-end story, select **Run Demo**. It intentionally resets synthetic records first. The existing nine-step walkthrough creates a parcel, receives/sorts/dispatches it, records a sample courier delivery and triggers a route breakdown. Let it advance automatically or choose **Next Step Now**.
5. At Step 8, review **Problems & Incidents**: ranked parcels, the suggested relief courier, revised ETAs and editable notification drafts. The suggestion is estimated and rule-based; it does not call a live AI agent.
6. Click **Approve & Dispatch Proposal**. Step 9 opens Reports with updated routes/statuses and the **Simulated Customer Notification Log**. No real email/SMS is sent. Reject is also supported, but approval shows the recovery path.
7. Choose **Switch Role / Account**, then a courier. Inspect **Route & Stops**, **QR Pickup & Route Builder**, and **Shift & Vehicle**. For an active stop, use **Deliver + Photo → Capture Sample Drop-off Photo → Confirm Delivered**. The proof is local synthetic artwork; no camera permission or external upload is needed.
8. Exit the courier app. Open **Receiver Tracking Experience**, choose one of its sample tracking numbers, then **Send Simulated Code → Auto-fill code → Verify & View Parcel**.
9. Return to sign-in, choose the manager again and show the updated Dashboard/Reports.

### Restart/reset and refresh

**Reset Demo Data** already exists in the manager sidebar and walkthrough bar. It replaces only this browser origin's synthetic demo records with the original seed, resets the walkthrough and leaves backend records untouched. **Run Demo** also starts from that seed. Use reset before a new presentation. It is not a backend reset.

Synthetic records persist in localStorage on the same browser origin. Reload returns to account selection safely; choose the account again to continue inspecting saved records. The walkthrough timer and selected role are not restored after reload. Custom demo accounts are session-only. Changing host/port or browser profile creates a separate local demo workspace.

### Presentation limitations

- Demo GPS, routes, ETAs, AI proposals, notifications and reports are simulated. Optional Mapbox configuration is outside the recommended presentation setup.
- Real Mode is Phase 1 only: gateway authentication and read-only shipment list/detail. Other real modules, writes, tracking history and label PDFs are unavailable.
- Installable PWA output is built; first-time package installation and first page load are not guaranteed offline. Browser installation prompts vary. A dev server is sufficient for the professor presentation.
- The existing Vite `__dirname` compatibility and large-bundle warnings are non-blocking. No new dependencies were added for this release.
- The review screenshots below show synthetic local test records and are not credentials or product data.

Phase 1 connects gateway authentication and **read-only shipment list/detail**. Other real modules and all shipment writes are unavailable. Mock Mode retains the existing demo workflows.

## Mock Mode

From `C:\Users\ASUS\Desktop\ME\frontend` in PowerShell:

```powershell
$env:VITE_USE_MOCK_API = 'true'
npm run dev
```

Choose a demo manager. The existing dashboard, warehouse, courier and walkthrough actions remain available. Mock records use the existing localStorage key; tokens never use localStorage.

## Real Mode through port 8080

Start the existing backend separately. The frontend does not start services or create backend sample records.

```powershell
$env:VITE_USE_MOCK_API = 'false'
$env:VITE_API_BASE_URL = 'http://localhost:8080'
npm run dev
```

Alternatively copy `.env.example` to ignored `.env.local` and set these values. Restart Vite after changing settings. Shell values take precedence. Vite configuration is bundled at build time, including production builds.

Development proxies `/api/` to the gateway without changing the path. Production calls the gateway directly and needs its CORS allowlist to permit the frontend origin. Use HTTPS for a hosted production gateway. Never put secrets in `VITE_*` variables.

### Login → list → detail

1. Log in with an existing backend account. Demo accounts are not backend credentials. Register only when you intend to create a real account.
2. Overview shows the real role, organization, branch and team. Select **Open Shipments** or **Shipments**.
3. The client requests `GET /api/shipments?branchId=<session branchId>` with a Bearer token. Empty arrays produce an empty state, never sample records.
4. Search/filter locally, including Cancelled status and the separate READY/HELD pickup states.
5. Select a tracking number to request `GET /api/shipments/{trackingNo}`. Missing fields display “Not provided”.
6. Reload the tab and reopen Shipments to check session restoration. Log out to request gateway revocation and clear the complete local session.
7. Use Retry after a gateway error. A 403 is a permission error and does not trigger refresh.

Real Mode has no creation, editing, scans, status updates, cancel, release, custody/QR behavior, tracking history or PDF-label actions. LocalDateTime values are displayed as supplied, without timezone conversion. Unsupported fields are not filled with sample data.

## Session strategy

For this class demo, tokens and identity/scope fields use per-tab **sessionStorage**, under `deego.gateway.session.v1`, plus an in-memory copy. They survive reloads and normally end with the tab session. Corrupt/incomplete sessions are discarded; blocked storage falls back to memory. Session storage is accessible to same-origin scripts and may be copied when duplicating tabs: it is not a production security boundary.

**Production should move refresh-token handling to a Secure HttpOnly cookie**, with an appropriate SameSite/CSRF design agreed with the backend. Do not put tokens in localStorage, logs, URLs or public environment settings.

A protected 401 triggers one coordinated refresh and one retry using rotated tokens. A rejected refresh or second 401 clears the session. Login/register do not auto-refresh. Permission, not-found, conflict and network errors do not cause refresh loops. Logout clears locally before waiting for the server; an in-flight refresh cannot restore a logged-out session. The gateway checks the actual validity of restored sessions on requests.

## Backend prerequisites

- Gateway, user-service/session validation and shipment-service/database must be reachable.
- A session needs a real organization and branch. Missing scope shows an explanation, never sample IDs.
- Registration needs a Turnstile token when `TURNSTILE_SECRET` is configured. This phase does not add that widget/token flow; existing-account login is unaffected.
- IDs must fit JavaScript's safe integer range; string IDs are not silently coerced.
- Edit, custody, media and other module contracts remain outside this phase.

## Verification

```powershell
npm run lint
npm test
npm run build
```

No frontend test framework or test script existed before this phase. Focused tests use Node's built-in runner and the already installed `tsx`; no dependencies were added. They use isolated synthetic transports/session stores, not a live gateway. Successful live login and shipment reads must be verified separately against a running backend.

## Phase 1 design review

The `frontend-shipments-ux` presentation update keeps the existing auth, session, HTTP, shipment API and DTO adapter implementations unchanged. The interface uses the existing navy/canvas/amber palette, an original inline SVG logistics illustration, mobile shipment cards and a current-status lifecycle guide. The guide is not tracking history and never marks earlier scans as confirmed. Summary counts describe only the loaded manifest; In progress includes At warehouse, Sorted, Out for delivery and Rescheduled.

Desktop/mobile review images are in `ux-review/`: `login-desktop.jpg`, `login-mobile.jpg`, `register-desktop.jpg`, `register-mobile.jpg`, `shipments-desktop.jpg`, `shipments-mobile.jpg`, `detail-desktop.jpg`, `detail-mobile.jpg`. These are review artifacts, not product assets. Shipment images show isolated local integration records, not built-in or hardcoded real-mode data. The illustration is original; no external images or new dependencies were added.

`ux-review/professor-demo.jpg` shows the reset synthetic manager dashboard used for the release smoke test. The demo regression tests exercise intake, sorting, dispatch, delivery proof, incident approval, notifications, storage restoration and reset with network access disabled; the original 20 Phase 1 tests remain intact.

Use the Mock/Real commands above, optionally adding `-- --host 127.0.0.1 --port 3001` to `npm run dev`. Restart the dev server when changing modes. Real Mode needs the local gateway on 8080 and a backend account assigned to a branch. The existing session-storage production caveat still applies.

## Backend handoff: a separate integration phase

The professor presentation above is complete in Demo Mode. A full **real-backend** presentation is a later phase; it is not a requirement to start this frontend demo. The following is a source review, not a claim that all services are currently healthy or that every endpoint was tested live.

### Documentation and code evidence

Read [Project Brief](../DEE-Go-Project-Brief.md), [Frontend Vision](../DEE-Go-Frontend-Vision.md), [Backend Log](../DEE-Go-Backend-Log.md), [Progress](../DEE-Go-PROGRESS.md), [environment setup](../ENVIRONMENT_SETUP.md), and [startup incident](../SERVICE_STARTUP_INCIDENT.md) together with the current controllers. Older progress sections describe previous states. For example, current code has gateway token/session checks, partner routes and PDF label rendering even where older paragraphs call them missing. The current frontend calls the gateway, not service ports.

| Classification | Current evidence and next work |
|---|---|
| Documented and implemented in source | Auth register/login/refresh/logout and shipment reads have handlers and service implementations. The Phase 1 client integrates these. Its original automated tests remain in `tests/integration.test.ts`. Live verification requires a healthy local stack. |
| Implemented but not frontend-integrated | Shipment booking, cancel/release/status, partner reschedule and PDF labels; tracking events; warehouse; fleet; routing/proposals; delay plans/chat; notifications/webhooks; analytics; simulation; branch/team/account/activity endpoints. Their controllers exist; that does not establish complete feature parity or current live readiness. |
| Documented but not implemented or incomplete | Bulk booking, general shipment editing and account re-enable have no controller mappings in this tree. Plan/quota enforcement and production rate limits remain future work. Backend GUIDE/PREPARE modes currently return fixed text, not structured UI actions. SMS provider delivery and a live client notification stream are not provided by merely storing `SMS`/`WS` rows. Routing's polyline is a stand-in, not road geometry. |
| Requires sample database data | A coherent isolated fixture across user, shipment, warehouse, fleet, routing, tracking, notifications, plans and analytics databases; see below. Browser demo seed data is not that fixture. |
| Requires live verification | All new integrations, organization/branch/role isolation, error recovery, closed/held parcel rules, plan approve/reject/apply outcomes, refresh/revocation, label bytes, optional email/model behavior and cross-service updates. No live simulation or external messaging was run for this release. |
| Requires load-balancer verification | Two distinct shipment instances behind the gateway and Nacos, with shared shipment storage and identical auth configuration. Existing configuration/scripts are evidence of implementation intent, not a result from this release review. |

### Existing gateway contracts for later frontend work

These examples are present in the controllers and gateway configuration. They are **not new endpoints to implement**, and they were not exercised by the backend-free professor walkthrough:

- Shipment writes: `POST /api/shipments`, `PATCH /api/shipments/{trackingNo}/status`, `POST /api/shipments/{trackingNo}/cancel`, `POST /api/shipments/{trackingNo}/release`. Partner booking/read/label/reschedule handlers live under `/partner/v1/shipments`; PDF bytes are served by `GET /labels/{trackingNo}.pdf`.
- Tracking: `POST /api/tracking/events`, `GET /api/tracking/{trackingNo}`. Warehouse: `POST /api/warehouse/arrivals`, `POST /api/warehouse/sorts`, and parcel/backlog/flow reads.
- Fleet: courier/vehicle/shift writes, courier location/trail/load reads, and delay report/read/clear under `/api/fleet`. Routing: `/api/routes`, `GET /api/routes/{id}/map`, and proposal create/read/apply under `/api/routes/proposals`.
- Plans: create/read/approve/reject/revise/apply under `/api/ai/plans`. Chats: `/api/ai/chats` and follow-up messages. Gateway `/api/ai` removes two path segments; do not send `/api/ai` directly to the AI service.
- Notifications: `/api/notifications`; webhook register/list/events/retry under `/api/webhooks`. Analytics: `/api/analytics/days/{day}` and `/derived`. Simulation handlers exist under `/api/simulations`, including `/live`; do not run the live writer against shared or production data.
- Branch/account/invite/activity operations exist under `/api/auth`. Email verification/reset endpoints exist, but their frontend flows are not integrated; Turnstile and email delivery need their own configured and verified environment.

For general shipment edit, bulk booking and account re-enable, agree the request/response contracts with the backend team first. No URL should be invented in the frontend. Proof-of-delivery UI parity also needs a contract review: a tracking event's `mediaRef` alone does not establish a media upload/storage service.

### Isolated sample data required later

Prepare synthetic, repeatable fixtures on the later integration branch, without public passwords or tokens in source. Include two organizations for isolation checks; an owner on the main branch; a second branch with manager, staff and courier assignments; warehouses and READY/HELD parcels with valid reasons and statuses; matching courier users, vehicles and active shifts; routes/stops on the intended service date; GPS/trail data in local Redis; tracking events and delivery/failure examples; an open delay with a pending plan; simulated/local notification rows; and analytics rows for the demonstration date. Keep numeric IDs consistent across service references. Do not import the browser demo's `SD-...` identifiers as backend `DG...` shipments.

All broader operational screens still use Mock data. Real Mode intentionally mounts only Overview and read-only Shipments; it does not mix these screens with the mock engine. Before a real operations presentation, finish these integrations one workflow at a time and verify permissions and data transitions through the gateway.

### Expected Gateway/Nacos/load-balancer demonstration

The existing Compose file defines `shipment-service` and `shipment-service-2`, with `DEEGO_INSTANCE=shipment-1` and `shipment-2`. The gateway uses `lb://shipment-service`; the shipment response exposes `X-Deego-Instance`. The minimum meaningful multi-instance demonstration is these two shipment processes, not duplicated entries pointing to the same process.

On the separate integration branch, check Nacos health and confirm both instances are registered, then send authenticated gateway reads and observe both instance identifiers while the same shipment remains consistent. Verify behavior when one instance is unavailable without losing data or bypassing authorization. The `nonacos` profile supplies fixed URLs; its default two entries both point to port 8082 and alone do **not** demonstrate two instances or Nacos discovery. The existing [balance script](../DEE-Go/scripts/test-balance.sh) writes local users/parcels and must only be considered later against isolated test data. It was not run here. Historical progress entries report earlier balance tests; those are not new live results.

Recommended next branch: `frontend-backend-integration-phase2`. First restore a healthy isolated local stack and align the contracts/fixtures, then integrate shipment writes and warehouse/tracking; follow with fleet/routes, incident decisions, notifications and analytics. Verify load balancing separately. Keep `frontend-shipments-ux` as the stable backend-free professor release; do not start mobile work as part of this handoff.
