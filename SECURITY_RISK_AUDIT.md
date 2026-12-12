# DEE-Go Security Risk Audit

**Audit date:** 2026-12-12

**Scope:** Backend Java services, API gateway, frontend, Docker configuration, environment templates, dependencies, and authentication/authorization design.

**Overall assessment:** The project has a usable authentication foundation, but it is not yet production-ready. The highest risks are unauthenticated Nacos exposure, shared fallback secrets, arbitrary webhook destinations, weak object-level authorization, and insecure local database defaults that could become production defaults if deployment settings are missed.

## Findings Summary

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🔴 CRITICAL | `docker-compose.nacos.yml` | 10 | Nacos authentication is disabled and the registry console/API is published on the host | 10/10 |
| 2 | 🔴 CRITICAL | `docker-compose.yml` | 70 | Nacos authentication is disabled in the optional Compose profile | 10/10 |
| 3 | 🔴 CRITICAL | `DEE-Go/user-service/src/main/resources/application.properties` | 36 | A known JWT signing secret is provided as a fallback | 10/10 |
| 4 | 🔴 CRITICAL | `DEE-Go/api-gateway/src/main/resources/application.yml` | 13 | The gateway uses the same known JWT fallback secret | 10/10 |
| 5 | 🟠 HIGH | `DEE-Go/notification-service/src/main/java/com/deego/notification/service/WebhookService.java` | 43-50, 145-150 | Webhooks accept arbitrary HTTP(S) destinations, enabling server-side request forgery | 9/10 |
| 6 | 🟠 HIGH | `DEE-Go/notification-service/src/main/java/com/deego/notification/controller/WebhookController.java` | 20-42 | Webhook operations do not verify that the caller owns or belongs to the organization | 9/10 |
| 7 | 🟠 HIGH | `DEE-Go/user-service/src/main/java/com/deego/user/service/AuthService.java` | 145-151 | Password reset and email verification flows have no endpoint-level rate limiting | 8/10 |
| 8 | 🟠 HIGH | `DEE-Go/user-service/src/main/resources/application.properties` | 15-17 | Database fallback credentials and insecure MySQL connection settings are committed | 9/10 |
| 9 | 🟠 HIGH | `docker-compose.yml` | 137-327 | Every application database connection disables TLS and permits public-key retrieval | 9/10 |
| 10 | 🟡 MEDIUM | `DEE-Go/api-gateway/src/main/resources/application.yml` | 32-38 | CORS accepts all localhost ports and every `*.vercel.app` origin with credentials | 7/10 |
| 11 | 🟡 MEDIUM | `DEE-Go/user-service/src/main/resources/application.properties` | 50-51 | Debug-level application logging and SQL logging are enabled in defaults | 8/10 |
| 12 | 🟡 MEDIUM | `DEE-Go/user-service/src/main/java/com/deego/user/security/SecurityConfig.java` | 22 | CSRF is disabled globally, although this stateless Bearer-token API may not require CSRF | 6/10 |
| 13 | ⚪ LOW | `DEE-Go/api-gateway/src/main/java/com/deego/gateway/AccessTokenFilter.java` | 67-90 | Session revocation performs a network lookup on every protected request | 8/10 |

## Detailed Findings

### 1-2. Nacos authentication disabled

**Risk:** `NACOS_AUTH_ENABLE=false` disables authentication for the Nacos console and API. The standalone Compose configuration publishes ports `8848` and `9848` on all host interfaces, allowing any reachable party to inspect or alter service discovery configuration.

**Impact:** Attackers may redirect gateway service discovery, expose internal configuration, or introduce malicious upstream endpoints.

**How to improve:**
- Enable `NACOS_AUTH_ENABLE=true`.
- Set strong unique Nacos credentials through `.env`.
- Generate a secure initial admin password rather than accepting Nacos defaults.
- Bind the console to `127.0.0.1` unless remote access is explicitly required.
- Use TLS and network segmentation for Nacos in a hosted environment.

### 3-4. Known JWT fallback secret

**Risk:** Both the user service and API gateway contain a fallback signing key. If `JWT_SECRET` is omitted, all running instances accept and create tokens signed with the public known value.

**Impact:** An attacker who knows the fallback can forge an access token and possibly reach protected APIs.

**How to improve:**
- Remove fallback JWT values from Java configuration and documentation examples.
- Fail startup when `JWT_SECRET` is absent or shorter than the required key size.
- Use at least 256 bits of cryptographically random entropy.
- Rotate the secret and invalidate existing sessions before a production release.
- Store the secret in a secret manager rather than a plain `.env` file on production hosts.

### 5. Webhook SSRF

**Risk:** [WebhookService.java](DEE-Go/notification-service/src/main/java/com/deego/notification/service/WebhookService.java) accepts `http://` or `https://` URLs and sends requests to them without blocking loopback, private, link-local, or cloud metadata addresses.

**Impact:** A permitted webhook caller could probe internal services, metadata endpoints, or other resources reachable by the notification container.

**How to improve:**
- Prefer HTTPS only.
- Resolve every hostname and reject loopback, private, link-local, reserved, and multicast ranges.
- Re-check DNS-to-IP mappings immediately before delivery to reduce DNS rebinding risk.
- Block redirects or validate the redirect destination with the same SSRF policy.
- Apply a strict egress allowlist for webhook destinations.
- Require an explicit operator-approved allowlist for internal integrations.

### 6. Missing webhook object-level authorization

**Risk:** The webhook controller accepts organization IDs and webhook/delivery IDs without checking the authenticated caller's organization or role. The gateway stamps identity headers, but the notification service does not appear to validate them itself.

**Impact:** Cross-organization webhook enumeration or operations may be possible if an attacker can supply another organization's ID or sequential resource ID.

**How to improve:**
- Derive organization and user identity from a validated authenticated context.
- Reject access unless the caller owns the organization or has an authorized role.
- Scope database queries by organization ID and caller identity.
- Use authorization-independent opaque identifiers where enumeration would still expose data.
- Do not trust X-Deego-* headers without an authenticated gateway-to-service mechanism.

### 7. Authentication endpoints lack rate limits

**Risk:** Login, password reset, verification resend, and refresh endpoints are publicly reachable through `/auth/**`. Turnstile protects registration only.

**Impact:** Credential attacks, account-lockout attempts, mail flooding, and refresh-token abuse are easier.

**How to improve:**
- Add distributed per-IP and per-account throttling at the gateway.
- Apply stronger throttling to login and password-reset endpoints.
- Return generic password-reset responses regardless of account existence.
- Rate-limit verification and reset mail generation.
- Add a lockout or progressive delay policy for repeated failed logins.
- Continue using Turnstile or another bot-control mechanism for high-risk public flows.

### 8-9. Database transport and fallback credentials

**Risk:** Service defaults use `root:deego_dev`, and every Compose database URL includes `useSSL=false&allowPublicKeyRetrieval=true`.

**Impact:** Database credentials are weak and predictable, and credentials may travel without TLS if the system is deployed with defaults.

**How to improve:**
- Remove `deego_dev` and `root` defaults.
- Fail startup if database credentials are missing.
- Create one least-privilege database account per service.
- Require TLS for hosted MySQL connections.
- Remove `allowPublicKeyRetrieval=true` unless it is strictly required for a verified setup.
- Rotate credentials and remove known values from tracked history where applicable.

### 10. CORS policy is broader than necessary

**Risk:** The gateway allows every localhost port and every `*.vercel.app` origin with credentials.

**Impact:** A malicious or compromised Vercel subdomain could potentially make credentialed browser requests if bearer credential handling permits it.

**How to improve:**
- Replace wildcard Vercel origins with explicit production frontend origins.
- Keep localhost origins in a development-only profile.
- Restrict allowed methods and headers to the actual API contract.
- Use a fixed origin allowlist derived from environment configuration.

### 11. Debug and SQL logging enabled

**Risk:** The user service enables DEBUG logging and MyBatis-Plus SQL stdout logging. SQL logging can expose queries and bound values depending on the driver and log settings.

**Impact:** Secrets, personal data, or sensitive business parameters may be copied into container logs and centralized log systems.

**How to improve:**
- Use INFO or WARN in production.
- Disable MyBatis SQL logging in production.
- Add structured logging and redaction of credentials, tokens, email addresses, and reset/verification codes.
- Restrict log access and set retention limits.

### 12. CSRF setting

**Risk:** CSRF protection is disabled in the user service. This is not necessarily exploitable because the API uses Bearer access tokens rather than browser cookies, and the browser cannot attach a Bearer token to a cross-site request automatically.

**Impact:** The setting may become dangerous if authentication later moves to cookies or if a future endpoint accepts browser credentials.

**How to improve:**
- Keep CSRF disabled only for a stateless Bearer-token API.
- Use cookie authentication with a same-site policy and CSRF tokens if refresh/access cookies are introduced.
- Document the trust model and reject Cookie-based authentication for state-changing endpoints.

### 13. Session validation latency and availability

**Risk:** Every protected gateway request asks the user service whether a JWT JTI is live. A user-service outage turns protected traffic unavailable even if JWT validation and gateway routing could continue.

**Impact:** Availability degradation and increased latency; revocation state becomes a service dependency.

**How to improve:**
- Cache short-lived revocation state in Redis.
- Fail open only where policy explicitly permits, or fail closed for sensitive operations.
- Consider short access-token lifetimes plus explicit logout/session APIs.
- Add gateway timeouts and a backstop retry/circuit-breaker policy already partially implied by session lookup.

## Additional Improvements

### Service-to-service trust

Business services consume `X-Deego-*` identity headers stamped by the gateway. These services should not trust those headers when called directly.

- Bind backend service ports only to the Docker network.
- Verify that host ports are not published for internal services.
- Add mutual TLS or signed service identities for cross-network deployments.
- Centralize authorization rather than repeating organization and role checks.

### Dependency and supply-chain security

- Add Maven dependency validation and a software bill of materials to CI.
- Run Dependabot or Renovate for Java and npm dependencies.
- Run `mvn dependency-check:check` or an equivalent vulnerability scanner in CI.
- Run `npm audit --omit=dev` and fail the build above a chosen severity.
- Pin Docker base and application image versions where practical.
- Scan built images for vulnerabilities and secrets.

### Secret-management validation

- Add startup checks that reject placeholder values in `.env.example`.
- Rotate the known JWT key and database password if they were ever used outside local development.
- Search Git history for AWS keys, database credentials, JWT secrets, Turnstile secrets, Mapbox tokens, and webhook secrets.
- Install and run a secret scanner (for example Gitleaks or TruffleHog) in CI.
- Ensure generated `.env` files are ignored by Git and never copied into Docker build context.

### Authorization coverage

The gateway has route-role checks, but route-level checks do not prove ownership of a specific organization, branch, shipment, warehouse, webhook, or plan.

- Add organization/branch scoping to every data query.
- Add service-level authorization tests that attempt cross-tenant access.
- Add tests for courier, staff, manager, and unauthenticated roles.
- Test that tampering with X-Deego-* headers does not grant privileges.

### Security headers and transport

- Configure HSTS at the public reverse proxy or CDN.
- Set `X-Content-Type-Options: nosniff`, frame protection, and a strict Content-Security-Policy.
- Terminate TLS at the public ingress and redirect HTTP to HTTPS.
- Avoid exposing management endpoints publicly.
- Add request-size limits and JSON depth/field validation.

### Registration and account lifecycle

- Require email verification before privileged organization actions if the verified state is intended to be an authorization boundary.
- Ensure verification and password-reset tokens are single use, short lived, and stored only as hashes.
- Consider adding refresh-token rotation and reuse detection.
- Revoke all sessions on password reset, role change, organization transfer, or account disable.

## Recommended Remediation Order

1. Enable Nacos authentication and remove public Nacos host ports.
2. Remove known JWT and database fallback secrets; rotate all values.
3. Protect webhooks against SSRF and add cross-tenant authorization.
4. Require TLS for MySQL and create least-privilege database users.
5. Add login/reset throttling and account abuse controls.
6. Narrow CORS and production host exposure.
7. Add authorization and security regression tests.
8. Add secret/dependency/container scanning to CI.
