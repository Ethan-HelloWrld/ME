# DEE-Go: professor demonstration frontend

DEE-Go is a logistics operations workspace for following parcels from booking and warehouse intake through courier dispatch, delivery and incident recovery. This release is intended for a university demonstration and includes two clearly separated modes: **Demo Mode** (also called Mock Mode), which runs synthetic operations entirely in the browser, and **Real Mode**, which connects the completed Phase 1 gateway authentication and shipment reads.

## Start the professor presentation

Use Node.js 22.12+ (tested with Node 24) and npm. Download the `frontend-shipments-ux` branch, extract it, and open a terminal in its `frontend` directory. A fresh download needs `npm ci` once; do not copy `node_modules` from another computer. No backend, Docker, database, API key or real account is required for Demo Mode.

PowerShell:

```powershell
npm ci
$env:VITE_USE_MOCK_API = 'true'
$env:VITE_MAP_PROVIDER = 'simulated'
npm run dev -- --host 127.0.0.1 --port 3000
```

macOS/Linux:

```sh
npm ci
VITE_USE_MOCK_API=true VITE_MAP_PROVIDER=simulated npm run dev -- --host 127.0.0.1 --port 3000
```

Open the local URL Vite prints (normally `http://127.0.0.1:3000`). If the port is busy, Vite may select another. Internet is needed to install packages initially; external fonts are optional and have system-font fallbacks. Keep `VITE_MAP_PROVIDER=simulated` for the presentation: no online map service is needed.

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
