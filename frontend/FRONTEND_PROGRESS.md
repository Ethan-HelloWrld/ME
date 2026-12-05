# DEE-Go Frontend — Progress

## 2026-12-05 — Authentication integration (vertical slice)

### Completed work

- **Two auth modes, switched by an env variable.**
  - `VITE_USE_MOCK_API=true` (the default): the existing demo flow is unchanged. You get the Demo Role Switcher, Demo Log In against `DEMO_ACCOUNTS` and Demo Sign Up, all with local browser data.
  - `VITE_USE_MOCK_API=false`: Log In and Sign Up call the real `user-service`. The Demo Role Switcher tab and the sample-email shortcuts are hidden.
- **Auth API client** (`src/services/authApi.ts`) for `POST /auth/login` and `POST /auth/register`.
  - It sends JSON and times out after 15 s.
  - Errors become user-friendly messages:
    - 400: invalid fields
    - 401: incorrect email or password
    - 409: email already registered
    - 502/503/504 or a network failure: cannot reach the server
    - 5xx: server problem
- **TypeScript types** (`src/types/auth.ts`) mirror the backend DTOs: `LoginRequest`, `RegisterRequest`, `AuthResponse`, plus the roles `CUSTOMER | COURIER | MANAGER`.
- **Form UX:**
  - A loading label shows while a request runs ("Signing in…" / "Creating account…").
  - The submit button and inputs are disabled during the request, so a second submit cannot start.
  - Errors appear in an alert box (`role="alert"`).
  - In backend mode the sign-up form adds a Password field (6–72 characters, checked before the request is sent).
- **Mapping the backend response to the app.**
  - A successful login or register becomes the app's existing `DemoAccount` shape, so navigation and the workspaces are unchanged: `MANAGER` maps to `manager` and `COURIER` maps to `courier`.
  - `CUSTOMER` accounts get a clear message, because this frontend has no customer workspace yet.
  - Operations data is still sample data. A real manager or courier is linked to the first sample branch or courier, the same way Demo Sign Up already works.
- **Session storage:** the JWT is kept **in memory only**, in React state in `App.tsx`. This matches the project's existing method, because `activeAccount` was never persisted. Nothing is written to `localStorage` or `sessionStorage`, and the token is cleared on "exit to role picker". The trade-off is that a page reload returns to the sign-in screen.
- **Dev proxy:** `user-service` has no CORS configuration. So in `npm run dev`, requests to `/auth/*` go to the same origin and Vite forwards them to `VITE_API_BASE_URL`. Production builds call `VITE_API_BASE_URL` directly, which will need CORS on the backend or gateway.
- **New `.env.example`.** The new `frontend/.gitignore` ignores `node_modules/`, `dist/`, `dev-dist/`, `.env` and `.env*.local`.

### Files changed

| File | Change |
|---|---|
| `.env.example` | **New.** `VITE_USE_MOCK_API`, `VITE_API_BASE_URL` (no secrets). |
| `.gitignore` | **New.** Ignores dependencies, build output and local env files. |
| `src/config/env.ts` | **New.** Reads the env flags. Mock mode is on unless the value is exactly `false`. |
| `src/types/auth.ts` | **New.** Backend DTO types and password length limits. |
| `src/services/authApi.ts` | **New.** Login/register client and `AuthApiError`. |
| `src/components/AuthScreen.tsx` | Mode-aware tabs, labels and notice. Async submit with loading and disabled state. Password field on backend sign-up. |
| `src/App.tsx` | `handleBackendAuthenticated` (response to account, role check). In-memory `authSession`, cleared on exit. |
| `vite.config.ts` | Dev-server proxy `/auth` → `VITE_API_BASE_URL` (default `http://localhost:8081`). |
| `FRONTEND_PROGRESS.md` | **New.** This file. |

No backend, Spring, Docker or root-level documentation files were touched. No dependencies were added.

### How to run: mock mode (default)

1. Install the dependencies. `--legacy-peer-deps` is needed because `package.json` already had a peer conflict before this work: esbuild `^0.25` vs vite 8's optional esbuild `^0.27 || ^0.28`. `--no-package-lock` keeps npm from writing a lockfile, since the repo uses `bun.lock`.
   ```powershell
   cd frontend
   npm install --legacy-peer-deps --no-package-lock
   ```
2. Start the dev server:
   ```powershell
   npm run dev
   ```
3. Open http://localhost:3000. No `.env.local` is needed. The demo accounts work as before, for example `ops@saharadeliveries.demo`.

### How to run: backend mode

1. Start MySQL and `user-service` on port 8081. See `DEE-Go-PROGRESS.md` at the repo root.
2. Create `frontend/.env.local`:
   ```
   VITE_USE_MOCK_API=false
   VITE_API_BASE_URL=http://localhost:8081
   ```
3. Run `npm run dev`. Use **Sign Up** (manager or courier role, password of 6+ characters), or **Log In** with an existing account.
4. Restart `npm run dev` after editing `.env.local`. Vite reads env variables only at startup.

### Verification results

- `npm run lint` (`tsc --noEmit`): **passed**, 0 errors.
- `npm run build`: **passed**. The existing warning that the main chunk is larger than 500 kB was already there before this change.
- Dev server with `VITE_USE_MOCK_API=false`:
  - `import.meta.env.VITE_USE_MOCK_API` was injected as `"false"`.
  - `POST /auth/login` went through the proxy. With user-service not running it returned `502 Bad Gateway`, and the UI now shows the "Cannot reach the DEE-Go server…" message for that.
- **Not verified:**
  - A successful login or register against a running `user-service`. It wasn't running on this machine.
  - A visual check in a browser. The in-app browser refused to open localhost in this session, so I couldn't take one.

### Next frontend tasks

1. Smoke-test backend mode against a running `user-service`: register, log in, wrong password, duplicate email.
2. Add a shared `apiClient` that attaches `Authorization: Bearer <token>` from the in-memory session, for the next services (shipments first).
3. Decide on session persistence with the backend team (for example an httpOnly refresh-token cookie) before keeping tokens across page reloads.
4. Add a customer/shipper workspace so `CUSTOMER` accounts can sign in.
5. Route through `api-gateway` (`/api/users/...`) once gateway auth routes and CORS are settled.
6. Replace the `logisticsApi.ts` mock calls for shipments with `shipment-service` endpoints when they exist.
7. Code-split the bundle to clear the 500 kB chunk warning.
