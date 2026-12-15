# DEE-Go delivery operations

DEE-Go is an authenticated, branch-scoped logistics workspace backed by the API Gateway. There is one running application: no Demo Mode, synthetic accounts, role switching, simulated tracking or browser-seeded operations. Old demonstration modules remain unmounted source/test fixtures; they are not imported by the application entry point.

## Start locally

Use Node.js 22.12+ and the existing dependencies. For a fresh checkout, use `bun install --frozen-lockfile` with the tracked Bun lockfile, or the existing npm fallback `npm install --legacy-peer-deps --no-package-lock`. No dependencies were added by this change.

PowerShell, from the repository:

```powershell
cd frontend
$env:VITE_API_BASE_URL = 'http://localhost:8080'
npm run dev -- --host 127.0.0.1 --port 3000
```

Linux/macOS:

```sh
cd frontend
VITE_API_BASE_URL=http://localhost:8080 npm run dev -- --host 127.0.0.1 --port 3000
```

Open http://127.0.0.1:3000. Vite forwards `/api/` unchanged to the Gateway. Without configuration, the Gateway target defaults to http://localhost:8080. `VITE_USE_MOCK_API` is no longer read. Do not put credentials in Vite variables: they are public build configuration. For a production build, set `VITE_API_BASE_URL` to the deployment Gateway URL (or an empty value for the default local target); configure Gateway CORS for the frontend origin. The backend must be running; a connection failure is shown with retry and never replaced by fictional data.

## Account and workflow

Sign in using a real backend account. Registration uses the backend's CUSTOMER, COURIER or MANAGER roles and optionally creates an organisation. Registration requires the server-supported verification flow if Turnstile enforcement is enabled; this frontend does not manufacture verification tokens. STAFF accounts are provisioned through the backend invitation workflow. Unassigned accounts receive an assignment message, not sample branch IDs.

The workspace exposes Dashboard, Shipments, Book shipment (MANAGER/STAFF), Warehouse (MANAGER/STAFF), Fleet & Routes, and Problems & Recovery. Server permissions remain authoritative. Begin with shipment browsing, book against an existing branch warehouse, review warehouses/routes, report a delay for an active-shift courier, prepare a plan, then review and approve or reject it as a manager. **Approval does not apply a plan or dispatch a courier.** Unsupported actions are absent; see [API_HANDOFF.md](API_HANDOFF.md).

## Session and privacy

The full session uses per-tab `sessionStorage`, never localStorage. Refresh restores that session; authenticated requests attach Bearer authorization and attempt one refresh after a 401, with concurrent refresh deduplication and no retry loop. Logout immediately clears the session even if server revocation fails. Production should move refresh-token handling to a Secure HttpOnly cookie with corresponding server and CSRF protections.

API requests use `cache: no-store`. Startup and logout remove the legacy demo storage key and app caches; startup unregisters the old app-shell worker and reloads once when needed. The build emits a retiring worker at the previous service-worker URL rather than installing another offline shell. Private operations are unavailable offline. When upgrading an installation that is offline and still controlled by an old worker, reconnect and reload so the worker update can retire; an old offline bundle cannot be remotely erased.

## Backend requirements and limits

Run the repository's documented local Gateway (8080), user-service, shipment-service and their local infrastructure. Warehouse, fleet, routing and agent services are additionally needed for the corresponding screens; an unavailable service shows an error. Use isolated local data for testing. No test credentials are shipped. No public tracking screen is exposed because the Gateway currently authenticates tracking endpoints. No fake notification, report or map screens are mounted.

```sh
npm test
npm run lint
npm run build
```

See API_HANDOFF.md for exact connected endpoints and backend prerequisites for further operations.
