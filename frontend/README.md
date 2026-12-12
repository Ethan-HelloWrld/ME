# DEE-Go frontend: integration Phase 1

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
