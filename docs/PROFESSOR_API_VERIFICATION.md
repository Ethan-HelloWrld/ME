# Professor API verification - Phase 2A teammate handoff

Date: 2026-12-13 (Asia/Shanghai). Branch: `frontend-backend-integration-phase2`.
Starting/stable commit: `e171aac8c03e23dc1a9586e7c5333b8272d973af`.

**IMPLEMENTED: Phase 2A source is prepared for teammate live verification and review.** This is not a complete or production-ready integration. Docker is unavailable on the authoring machine. The user authorized committing and pushing this review branch without live verification; stable frontend files remain unchanged.

## Documentation and inventory

Sources reviewed: DEE-Go-Project-Brief.md, DEE-Go-Requirements-Analysis.md, DEE-Go-Frontend-Vision.md, DEE-Go-Backend-Log.md, DEE-Go-PROGRESS.md, PROJECT_TECHNICAL_ANALYSIS.md, ENVIRONMENT_SETUP.md, SERVICE_STARTUP_INCIDENT.md, frontend/README.md, frontend/FRONTEND_PROGRESS.md, security audit documents; current controllers/DTOs, service logic, relevant Flyway schemas, Gateway routes and existing scripts (lib, seed-check, test-gateway, test-branch-scope, test-balance). Shell scripts were read, not run against data.

The Backend Log is the intended endpoint contract. Dated prose conflicts with working source: PDF rendering/partner handlers/cancellation exist, default Compose uses Nacos, STAFF may perform warehouse work, and frontend Phase 1 now uses Gateway auth/shipment reads. Requirements FR-12 identified incomplete transitions; this draft repairs them while preserving the existing ARRIVED -> OUT_FOR_DELIVERY scan contract. Cancellation permissions beyond closed-state protection remain an open product question (OQ-02).

Count: **86 unique documented business method/path pairs**, collapsing query variants and /api aliases, excluding framework health and illustrative ellipsis paths. All 86 have matching controllers. There is also an internal `POST /routes/stops/actual` handler. **0 new endpoint paths**. Handler/service/schema presence is not proof of a fully implemented secure feature. The full matrix below records these distinctions.

## Architecture and minimum story

Browser -> Gateway :8080 -> Nacos discovery -> Spring Boot services -> per-service MySQL schemas; fleet also uses Redis. Two shipment instances share shipment_db. /api paths drop one prefix; /api/ai drops two. Partner and label paths retain their prefixes. JWT/session validation and stamped scope headers remain the Gateway boundary. Direct service ports are trusted internal APIs, not independently authenticated APIs, and must not be exposed remotely.

Minimum story: register/login -> shipment create/list/search/detail -> arrival/sort -> courier/route -> dispatch/tracking -> incident/pending plan -> manager decision/apply -> notification/report reads -> refresh/logout/revoked-token rejection. AuthResponse supplies current user identity; no undocumented /me endpoint is invented.

## Changes prepared

- `GET /api/shipments`: optional status/search filters; existing branchId/pickup and array response preserved. Search matches tracking, external order and recipient name after existing scope filtering. Invalid status or search over 128 characters returns 400. Filtering uses the scoped in-memory manifest; no pagination.
- Shipment updates reject backward/invalid transitions (400), preserve same-state idempotency and existing closed/held conflicts (409).
- Tracking validates stamped shipment ownership before reads/scans; missing/unreachable/rejected shipment operations now fail with sanitized errors instead of silently succeeding. Existing local transaction rolls back on these errors. This is not a distributed transaction: remote success followed by a local commit failure still needs reconciliation testing.
- Route proposal apply: manager-only Gateway rule plus organization/write-branch checks. Staff can prepare routes/proposals. Explicit manager application is the proposal approval action; AI plan application retains its APPROVED prerequisite.
- Plan operations check incident/parcel ownership using existing fleet/shipment reads with bounded timeouts. Decision actor comes from stamped identity. Existing private inter-service calls remain compatible; no schema migration added.
- Existing configurable X-Deego-Instance filter remains intact; a unit test checks two distinct values and unchanged bodies. Gateway header preservation is not live-verified.

Roles: M=MANAGER, S=STAFF, C=COURIER, A=authenticated with resource scope. Team OWNER differs from JWT MANAGER. Plan decisions/proposal application require M; warehouse/route preparation M/S; shift opening M/C; notifications/report writes M. Auth/branch membership rules remain in user-service.

## Unfinished security and contract work

**Shared multi-organization readiness is blocked.** Notification outbox and daily analytics persistence lack tenant dimensions. Fleet vehicle/shift/location ownership, aggregate reads, route resource references, warehouse write ownership across service hops, and chat/webhook scope need further implementation/review. Plan application must validate the chosen courier's organization/branch/active availability as well as its parcels. The limited scope fixes here do not certify all endpoints. Legacy records with missing scope also require an explicit migration/admission policy.

Existing baseline default JWT/database fallbacks remain known risks; this dedicated Compose overrides them with fresh runtime values. The old deployment files were not rewritten. No new credentials or weaker authentication were introduced.

Missing/out-of-scope features: general shipment edit, bulk booking, account re-enable, quota/rate enforcement, structured GUIDE/PREPARE, real SMS/client stream and media upload/storage. Do not invent URLs. No production migrations, schemas, old migrations or dependency versions changed. Only the isolated database ownership marker is new infrastructure metadata.

## Isolated fixture and credentials

All new runtime files are in DEE-Go/professor-demo, outside Flyway migration locations. Every container is opt-in under profile professor-demo. Scripts additionally require -EnableLocalDemo, a local Docker socket, matching run labels, RAM-backed MySQL and a database ownership marker. Start refuses existing demo containers and occupied host ports. It never reuses an existing DB/volume or changes Docker settings. The internal network blocks cloud provider access; all published ports bind 127.0.0.1. No external provider credentials are inherited. No destructive database or cleanup command is included.

Seed registers the manager through Gateway, then loads connected fixture rows in one SQL transaction. A seeded marker makes a second run return before login/inserts; existing decisions are not reset. This is **designed idempotency, not a live-tested claim**. Actual twice-run counts, SQL execution and rollback still need MySQL verification. Fixture IDs/tracking numbers are fixed; service date defaults to 2026-12-13, optionally -ServiceDate. Auth registration/session timestamps use normal server time.

Contents: fictional organization/main branch/team; warehouse; manager/owner, warehouse staff, primary/relief couriers and shipper; two vehicles/active shifts; seven parcels spanning CREATED, AT_WAREHOUSE, SORTED, OUT_FOR_DELIVERY, DELIVERED, DELAYED plus HELD; matching tracking/scans/sorts; route/stop; breakdown; pending manual recovery plan; pending local WS outbox row; daily stats. No SMS/email is sent. The customer has no operational team/workspace.

| Synthetic email | Role |
|---|---|
| manager@professor.deego.test | MANAGER / OWNER |
| warehouse@professor.deego.test | STAFF |
| courier@professor.deego.test | COURIER |
| relief@professor.deego.test | COURIER |
| shipper@professor.deego.test | CUSTOMER |

No password is committed. Seed securely prompts for a newly chosen synthetic local password and copies its BCrypt hash to the isolated accounts. Never use a personal/production password. Tokens/passwords are not printed or saved. These accounts are not frontend Mock accounts.

## Startup, ports and PowerShell commands

Requires local Docker Desktop Linux engine, Compose v2 supporting --wait, and PowerShell 7 (verifier uses SkipHttpErrorCheck). Images: official mysql:8.0, redis:7-alpine, nacos/nacos-server:v2.4.3 and apps built by the existing Dockerfile. Never combine this standalone Compose with the normal stack. No mirror is configured.

From repository root, in one PowerShell session:

```powershell
.\DEE-Go\professor-demo\Stack.ps1 -Action Start -EnableLocalDemo
.\DEE-Go\professor-demo\Seed.ps1 -EnableLocalDemo
.\DEE-Go\professor-demo\Seed.ps1 -EnableLocalDemo # must be a no-op
.\DEE-Go\professor-demo\Verify.ps1 -EnableLocalDemo
.\DEE-Go\professor-demo\Verify.ps1 -EnableLocalDemo -VerifyFailover
.\DEE-Go\professor-demo\Stack.ps1 -Action Status -EnableLocalDemo
.\DEE-Go\professor-demo\Stack.ps1 -Action Stop -EnableLocalDemo
```

Startup order: MySQL -> Nacos schema initialization -> healthy Nacos -> applications -> all health checks -> manual fixture -> Gateway verification. Runtime secrets remain in this PowerShell session/container configuration, never a committed env file. Stop only stops this run's containers; it never removes them. Start refuses retained containers, so inspect them manually before another run. RAM MySQL data disappears when stopped. This is not a persistent/resettable demo database.

Loopback host ports: Gateway 8080; user 8081; shipment-1 8082; shipment-2 8092; tracking 8083; warehouse 8084; fleet 8085; routing 8086; notifications 8087; AI 8088; analytics 8089; MySQL 13307; Nacos 8848/9848. Redis is internal. Simulation is not started. All functional calls must use Gateway 8080; direct service requests are only health diagnosis.

## Gateway/Nacos/load-balancer verification

Verify.ps1 prepares checks for health, missing/invalid tokens, login, create/reused shipment, pickup/status/search filters, detail, invalid input/not-found, warehouse arrival/sort, tracking, couriers/routes/incidents/plans/outbox/report reads, refresh/logout/revocation. It logs method/path/status and safe instance IDs, not response bodies or tokens. It does not silently approve/reject data or certify all authorization cases.

Nacos readiness is /nacos/v1/console/health/readiness on 8848; registration list is /nacos/v1/ns/instance/list?serviceName=shipment-service&healthyOnly=true. Require two healthy distinct registrations. Twenty authenticated Gateway reads must preserve consistent shipment IDs/statuses and observe both professor-shipment-1 and professor-shipment-2 headers. Optional failover stops only the run-owned first shipment container, waits for discovery/cache convergence, requires successful reads from the remaining copy, restarts the first in finally, then requires both registrations/identities again.

**Observed identities: NONE. Registration: NOT VERIFIED. Load balancing: NOT VERIFIED. Failover: NOT VERIFIED.** Docker CLI is absent from PATH and the standard Docker Desktop installation path here. No backend processes/containers/databases were created or stopped. No operational live request or simulation ran. The pre-existing frontend server on 3001 was left running.

Additional acceptance still required: wrong-role plan/proposal decisions (403); second organization and branch isolation (403); apply-before-approve (409), approve/reject persistence and correctly scoped active relief courier; notification/report scope; invalid/held/closed scans; session revocation; twice-run seed counts/rollback; Gateway header preservation and failover after cache convergence. The current script does not replace these cases.

## Automated verification commands

```powershell
cd DEE-Go
# Full reactor verify needs per-module isolated database configuration; see below.
# Focused checks are additional, not a replacement for the full suite:
.\mvnw.cmd -pl api-gateway,shipment-service,tracking-service,routing-service,ai-agent-service -am '-Dtest=ApiGatewayApplicationTests,AccessTokenFilterTest,ShipmentTransitionsTest,ShipmentServiceTest,InstanceHeaderFilterTest,TrackingScopeTest,RoutingScopeTest,PlanScopeTest' '-Dsurefire.failIfNoSpecifiedTests=false' test
cd ..\frontend
npm test
npm run lint
npm run build
```

BLOCKED: ten database-backed context tests need isolated MySQL. The earlier full reactor verify attempt failed with MySQL Communications link failure (underlying getsockopt permission/connection failure); no assertions or tests were disabled. The Gateway context test is included in the final non-Docker run. Final non-Docker verification: **17 backend tests passed** (16 focused plus one Gateway context), zero failures/errors/skips. Ten existing database-backed context tests remain BLOCKED by missing MySQL; they were not rerun in this finalization. No new automated check failed. Focused tests use mocks and do not prove SQL or live Gateway integration. Frontend: 22 tests passed, lint passed, production/PWA build passed; existing Vite __dirname/chunk-size warnings remain. No existing tests were removed, skipped by editing, or weakened. Unit tests use mocks and do not prove persistence/live integration.

PowerShell syntax parsing and YAML parsing passed. Static assertions verified opt-in profiles, ownership labels, loopback bindings, internal service URL hosts, private network and tmpfs. Docker Compose runtime validation and fixture execution are blocked.

## Final verification classifications

| Classification | Evidence |
|---|---|
| IMPLEMENTED | Existing endpoint repairs, scoped admission checks, fixtures, isolated Compose and verification scripts. No new endpoint paths; response DTOs remain compatible. |
| AUTOMATED_TEST_VERIFIED | Complete backend compilation; **17 backend tests passed** (16 focused tests plus the Gateway Spring context test), zero failures/errors/skips; frontend 22 tests, lint, production/PWA build; PowerShell parsing and YAML safety assertions. |
| BLOCKED | Ten existing database-backed context tests require local MySQL; Docker CLI/Desktop were unavailable. Earlier full verify failed on database connectivity. These tests are not disabled and must run on the teammate's stack. |
| LIVE_VERIFICATION_REQUIRED | Fixture first/second execution, Gateway journey, scope/actor checks, rollback, Nacos registration, header preservation, two-instance balancing and failover. |
| NOT_TESTED | Docker Compose runtime validation, actual SQL fixture execution and external messaging/providers. No live containers or databases were started; no X-Deego-Instance values were observed live. |

Automated checks do not certify complete tenant isolation. Notifications, analytics, fleet, warehouse cross-service writes and route references retain the limitations described above. Existing frontend Demo Mode is unchanged; Phase 1 Real Mode DTO/API contracts are preserved. No new secrets, real personal data, generated outputs or machine-specific absolute paths are part of this change. Synthetic test keys/accounts are intentional. Fixture/password handling remains local and opt-in; it cannot run automatically through application startup/Flyway.

## Teammate database-backed test commands

After the isolated Stack Start command above succeeds, keep the same PowerShell 7 session so its random credentials remain in memory. Run these commands from the repository root. They select the isolated MySQL port/schema for each module, avoiding the default port 3306 and avoiding one shared DB_URL across services. Do not substitute an existing/shared database.

```powershell
Push-Location DEE-Go
$phase2DbModules = [ordered]@{
    'user-service'='user_db'; 'shipment-service'='shipment_db';
    'tracking-service'='tracking_db'; 'warehouse-service'='warehouse_db';
    'fleet-service'='fleet_db'; 'routing-service'='routing_db';
    'notification-service'='notification_db'; 'ai-agent-service'='ai_agent_db';
    'analytics-service'='analytics_db'; 'simulation-service'='simulation_db'
}
$phase2Saved = @{}
foreach ($key in @('DB_URL','DB_USER','DB_PASSWORD','JWT_SECRET','NACOS_ADDR')) {
    $phase2Saved[$key] = [Environment]::GetEnvironmentVariable($key,'Process')
}
try {
    if (-not $env:PROFESSOR_DB_PASSWORD -or -not $env:PROFESSOR_JWT_SECRET) {
        throw 'Use the same PowerShell session that started the isolated stack.'
    }
    $env:DB_USER='root'
    $env:DB_PASSWORD=$env:PROFESSOR_DB_PASSWORD
    $env:JWT_SECRET=$env:PROFESSOR_JWT_SECRET
    $env:NACOS_ADDR='127.0.0.1:8848'
    foreach ($entry in $phase2DbModules.GetEnumerator()) {
        $env:DB_URL="jdbc:mysql://127.0.0.1:13307/$($entry.Value)?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC"
        .\mvnw.cmd -pl $entry.Key verify
        if ($LASTEXITCODE -ne 0) { throw "Module verification failed: $($entry.Key)" }
    }
    .\mvnw.cmd -pl api-gateway verify
    if ($LASTEXITCODE -ne 0) { throw 'Gateway verification failed.' }
} finally {
    foreach ($key in $phase2Saved.Keys) {
        [Environment]::SetEnvironmentVariable($key,$phase2Saved[$key],'Process')
    }
    Pop-Location
}
```

This procedure is LIVE_VERIFICATION_REQUIRED, not executed here. Diagnose any dependency/Redis/context failure without switching to production or weakening tests. The isolated Redis is not published to the host; tests that actively use Redis need a reviewed local test connection strategy. Current context tests must not be treated as a full distributed workflow test.

## Fixture idempotency evidence to collect

Before first Seed, after first Seed, and after second Seed, capture counts/IDs from the run-owned tmpfs MySQL. Check organization, app_user, branch/team, warehouse, courier/vehicle/shift, shipment, tracking_event, route/route_stop, delay_incident, delay_plan, notification_outbox and daily stats. Use SQL COUNT(*) and ordered IDs/tracking numbers only; never select password hashes, access sessions or refresh-token contents. First execution should create the documented fixture; second execution must leave counts and identifiers unchanged and return the existing seeded marker. Check cross-service numeric references explicitly: service schemas intentionally have no cross-service foreign keys. A successful SQL parse or a no-op marker alone is not enough evidence. Collect fixture counts before running the mutation verifier.

## Configuration caveat before live startup

Expected configured identities are `professor-shipment-1` and `professor-shipment-2`. The Gateway is expected to preserve their response header, but this is LIVE_VERIFICATION_REQUIRED. The current draft uses distinct loopback host ports 8082/8092 while both containers listen internally on 8082. That supports distinct container registrations, but the earlier request for distinct server PORT values is not yet implemented. Review the second PORT, port binding and matching service URL together before claiming that requirement is met. No new endpoint scope was added in this finalization.

## Endpoint matrix

C=controller; S=service source; P=persistence present. Y means source presence, not a tested complete feature. Every live result is LIVE_VERIFICATION_REQUIRED. Paths/DTO details remain authoritative in Backend Log and current controllers. Existing live shell tests are not counted as automated Java coverage. All rows need a healthy isolated stack and complete scope review.

| Area / feature | Method | Documented path | Gateway path | Role | C | S | P | Route | Test evidence | Live | Frontend | Blocker |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| fleet `/fleet/shifts` | POST | `/api/fleet/shifts` | `/api/fleet/shifts` | M/C | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| shipments `/shipments/{trackingNo}` | GET | `/shipments/{trackingNo}` | `/api/shipments/{trackingNo}` | A + scope | Y | Y | Y | Y | Service/transition unit tests | LIVE_VERIFICATION_REQUIRED | Phase 1 | Local stack; scope review |
| auth `/auth/register` | POST | `/auth/register` | `/api/auth/register` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Phase 1 | Local stack; scope review |
| auth `/auth/login` | POST | `/auth/login` | `/api/auth/login` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Phase 1 | Local stack; scope review |
| auth `/auth/refresh` | POST | `/auth/refresh` | `/api/auth/refresh` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Phase 1 | Local stack; scope review |
| auth `/auth/logout` | POST | `/auth/logout` | `/api/auth/logout` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Phase 1 | Local stack; scope review |
| auth `/auth/sessions/{jti}` | GET | `/auth/sessions/{jti}` | `/api/auth/sessions/{jti}` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/verify` | POST | `/auth/verify` | `/api/auth/verify` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/verify/resend` | POST | `/auth/verify/resend` | `/api/auth/verify/resend` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/forgot` | POST | `/auth/forgot` | `/api/auth/forgot` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/reset` | POST | `/auth/reset` | `/api/auth/reset` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/invites` | POST | `/auth/invites` | `/api/auth/invites` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/accounts/{userId}/move` | POST | `/auth/accounts/{userId}/move` | `/api/auth/accounts/{userId}/move` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/branches/{branchId}/delete` | POST | `/auth/branches/{branchId}/delete` | `/api/auth/branches/{branchId}/delete` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/organizations/{organizationId}/branches` | GET | `/auth/organizations/{organizationId}/branches` | `/api/auth/organizations/{organizationId}/branches` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/branches` | POST | `/auth/branches` | `/api/auth/branches` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/branches/{branchId}/invites` | GET | `/auth/branches/{branchId}/invites` | `/api/auth/branches/{branchId}/invites` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/invites/claim` | POST | `/auth/invites/claim` | `/api/auth/invites/claim` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/branches/{branchId}/accounts` | GET | `/auth/branches/{branchId}/accounts` | `/api/auth/branches/{branchId}/accounts` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/accounts/{userId}/deactivate` | POST | `/auth/accounts/{userId}/deactivate` | `/api/auth/accounts/{userId}/deactivate` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| shipments `/shipments` | GET | `/shipments?pickup=READY` | `/api/shipments` | A + scope | Y | Y | Y | Y | Service/transition unit tests | LIVE_VERIFICATION_REQUIRED | Phase 1 | Local stack; scope review |
| shipments `/shipments` | POST | `/shipments` | `/api/shipments` | A + scope | Y | Y | Y | Y | Service/transition unit tests | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| shipments `/shipments/{trackingNo}/release` | POST | `/shipments/{trackingNo}/release` | `/api/shipments/{trackingNo}/release` | A + scope | Y | Y | Y | Y | Service/transition unit tests | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| shipments `/shipments/{trackingNo}/label` | GET | `/shipments/{trackingNo}/label` | `/api/shipments/{trackingNo}/label` | A + scope | Y | Y | Y | Y | Service/transition unit tests | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| shipments `/shipments/{trackingNo}/status` | PATCH | `/shipments/{trackingNo}/status` | `/api/shipments/{trackingNo}/status` | A + scope | Y | Y | Y | Y | Service/transition unit tests | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| shipments `/shipments/{trackingNo}/cancel` | POST | `/shipments/{trackingNo}/cancel` | `/api/shipments/{trackingNo}/cancel` | A + scope | Y | Y | Y | Y | Service/transition unit tests | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| labels `/labels/{trackingNo}.pdf` | GET | `/labels/{trackingNo}.pdf` | `/labels/{trackingNo}.pdf` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| tracking `/tracking/events` | POST | `/tracking/events` | `/api/tracking/events` | A + scope | Y | Y | Y | Y | Scope/error unit tests; no HTTP proof | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| tracking `/tracking/{trackingNo}` | GET | `/tracking/{trackingNo}` | `/api/tracking/{trackingNo}` | A + scope | Y | Y | Y | Y | Scope/error unit tests; no HTTP proof | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| warehouse `/warehouse` | POST | `/warehouse` | `/api/warehouse` | M/S | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| warehouse `/warehouse` | GET | `/warehouse?branchId=` | `/api/warehouse` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| warehouse `/warehouse/arrivals` | POST | `/warehouse/arrivals` | `/api/warehouse/arrivals` | M/S | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| warehouse `/warehouse/sorts` | POST | `/warehouse/sorts` | `/api/warehouse/sorts` | M/S | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| warehouse `/warehouse/parcels/{trackingNo}` | GET | `/warehouse/parcels/{trackingNo}` | `/api/warehouse/parcels/{trackingNo}` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| warehouse `/warehouse/backlog` | GET | `/warehouse/backlog` | `/api/warehouse/backlog` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| plans `/plans/incidents/{incidentId}/finish` | POST | `/plans/incidents/{id}/finish` | `/api/ai/plans/incidents/{incidentId}/finish` | M | Y | Y | Y | Y | Scope helper tests; no HTTP/live proof | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/couriers/relocate` | POST | `/fleet/couriers/relocate` | `/api/fleet/couriers/relocate` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/couriers` | POST | `/fleet/couriers` | `/api/fleet/couriers` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/couriers` | GET | `/fleet/couriers?branchId=` | `/api/fleet/couriers` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/vehicles` | POST | `/fleet/vehicles` | `/api/fleet/vehicles` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/couriers/{id}/location` | POST | `/fleet/couriers/{id}/location` | `/api/fleet/couriers/{id}/location` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/couriers/{id}/location` | GET | `/fleet/couriers/{id}/location` | `/api/fleet/couriers/{id}/location` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/delays` | POST | `/fleet/delays` | `/api/fleet/delays` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/delays/{id}` | GET | `/fleet/delays/{id}` | `/api/fleet/delays/{id}` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/delays` | GET | `/fleet/delays?vehicleId=` | `/api/fleet/delays` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/delays/{id}/clear` | POST | `/fleet/delays/{id}/clear` | `/api/fleet/delays/{id}/clear` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| routes `/routes` | POST | `/routes` | `/api/routes` | M/S | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| routes `/routes` | GET | `/routes?branchId=` | `/api/routes` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| routes `/routes/{id}/map` | GET | `/routes/{id}/map` | `/api/routes/{id}/map` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| routes `/routes/proposals` | POST | `/routes/proposals` | `/api/routes/proposals` | M/S | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| routes `/routes/proposals/{id}` | GET | `/routes/proposals/{id}` | `/api/routes/proposals/{id}` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| routes `/routes/proposals/{id}/apply` | POST | `/routes/proposals/{id}/apply` | `/api/routes/proposals/{id}/apply` | M | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| plans `/plans/{id}/apply` | POST | `/plans/{id}/apply` | `/api/ai/plans/{id}/apply` | M | Y | Y | Y | Y | Scope helper tests; no HTTP/live proof | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| plans `/plans` | POST | `/plans` | `/api/ai/plans` | A + scope | Y | Y | Y | Y | Scope helper tests; no HTTP/live proof | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| plans `/plans/{id}` | GET | `/plans/{id}` | `/api/ai/plans/{id}` | A + scope | Y | Y | Y | Y | Scope helper tests; no HTTP/live proof | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| plans `/plans/{id}/reject` | POST | `/plans/{id}/reject` | `/api/ai/plans/{id}/reject` | M | Y | Y | Y | Y | Scope helper tests; no HTTP/live proof | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| plans `/plans/{id}/revise` | POST | `/plans/{id}/revise` | `/api/ai/plans/{id}/revise` | M | Y | Y | Y | Y | Scope helper tests; no HTTP/live proof | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| plans `/plans/{id}/approve` | POST | `/plans/{id}/approve` | `/api/ai/plans/{id}/approve` | M | Y | Y | Y | Y | Scope helper tests; no HTTP/live proof | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| chats `/chats` | POST | `/chats` | `/api/ai/chats` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| chats `/chats/{id}` | GET | `/chats/{id}` | `/api/ai/chats/{id}` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| chats `/chats/{id}/messages` | POST | `/chats/{id}/messages` | `/api/ai/chats/{id}/messages` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| notifications `/notifications` | POST | `/notifications` | `/api/notifications` | M | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Tenant persistence contract; local stack |
| notifications `/notifications` | GET | `/notifications?target=` | `/api/notifications` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Tenant persistence contract; local stack |
| webhooks `/webhooks` | POST | `/webhooks` | `/api/webhooks` | M | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| webhooks `/webhooks` | GET | `/webhooks?organizationId=` | `/api/webhooks` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| webhooks `/webhooks/{id}/events` | POST | `/webhooks/{id}/events` | `/api/webhooks/{id}/events` | M | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| webhooks `/webhooks/deliveries/{id}/retry` | POST | `/webhooks/deliveries/{id}/retry` | `/api/webhooks/deliveries/{id}/retry` | M | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| analytics `/analytics/days` | POST | `/analytics/days` | `/api/analytics/days` | M | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Tenant persistence contract; local stack |
| analytics `/analytics/days/{day}` | GET | `/analytics/days/{day}` | `/api/analytics/days/{day}` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Tenant persistence contract; local stack |
| simulations `/simulations` | POST | `/simulations` | `/api/simulations` | M | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| simulations `/simulations/live` | POST | `/simulations/live` | `/api/simulations/live` | M | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| simulations `/simulations/{id}` | GET | `/simulations/{id}` | `/api/simulations/{id}` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/activity` | GET | `/auth/activity?day=&branchId=` | `/api/auth/activity` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| auth `/auth/activity` | POST | `/auth/activity` | `/api/auth/activity` | Public or Bearer/membership: AuthController | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Internal write: Gateway intentionally 403 |
| analytics `/analytics/days/{day}/derived` | GET | `/analytics/days/{day}/derived` | `/api/analytics/days/{day}/derived` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Tenant persistence contract; local stack |
| shipments `/shipments/summary` | GET | `/shipments/summary?day=` | `/api/shipments/summary` | A + scope | Y | Y | Y | Y | Service/transition unit tests | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/couriers/{id}/trail` | GET | `/fleet/couriers/{id}/trail` | `/api/fleet/couriers/{id}/trail` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/delay-summary` | GET | `/fleet/delay-summary?day=` | `/api/fleet/delay-summary` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| warehouse `/warehouse/flow` | GET | `/warehouse/flow?day=` | `/api/warehouse/flow` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| routes `/routes/load` | GET | `/routes/load?courierId=&serviceDate=` | `/api/routes/load` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| fleet `/fleet/couriers/{id}/load` | GET | `/fleet/couriers/{id}/load` | `/api/fleet/couriers/{id}/load` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| routes `/routes/summary` | GET | `/routes/summary?day=` | `/api/routes/summary` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| partner `/partner/v1/shipments` | POST | `/partner/v1/shipments` | `/partner/v1/shipments` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| partner `/partner/v1/shipments/{trackingNo}` | GET | `/partner/v1/shipments/{trackingNo}` | `/partner/v1/shipments/{trackingNo}` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| partner `/partner/v1/shipments/{trackingNo}/label` | GET | `/partner/v1/shipments/{trackingNo}/label` | `/partner/v1/shipments/{trackingNo}/label` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |
| partner `/partner/v1/shipments/{trackingNo}/reschedule` | POST | `/partner/v1/shipments/{trackingNo}/reschedule` | `/partner/v1/shipments/{trackingNo}/reschedule` | A + scope | Y | Y | Y | Y | Context only; live scripts not run | LIVE_VERIFICATION_REQUIRED | Not integrated | Local stack; scope review |


## Committed file inventory

27 intended Phase 2A files for the review commit; no frontend files or existing production migrations changed:

- `DEE-Go/ai-agent-service/src/main/java/com/deego/ai_agent_service/controller/PlanController.java`
- `DEE-Go/ai-agent-service/src/main/java/com/deego/ai_agent_service/service/PlanScope.java`
- `DEE-Go/ai-agent-service/src/main/resources/application.properties`
- `DEE-Go/ai-agent-service/src/test/java/com/deego/ai_agent_service/service/PlanScopeTest.java`
- `DEE-Go/api-gateway/src/main/java/com/deego/gateway/AccessTokenFilter.java`
- `DEE-Go/api-gateway/src/test/java/com/deego/gateway/AccessTokenFilterTest.java`
- `DEE-Go/professor-demo/Seed.ps1`
- `DEE-Go/professor-demo/Stack.ps1`
- `DEE-Go/professor-demo/Verify.ps1`
- `DEE-Go/professor-demo/compose.yml`
- `DEE-Go/professor-demo/fixture.sql`
- `DEE-Go/professor-demo/guard.sql`
- `DEE-Go/professor-demo/local.defaults`
- `DEE-Go/routing-service/src/main/java/com/deego/routing_service/controller/RoutingController.java`
- `DEE-Go/routing-service/src/main/java/com/deego/routing_service/service/RoutingService.java`
- `DEE-Go/routing-service/src/test/java/com/deego/routing_service/service/RoutingScopeTest.java`
- `DEE-Go/shipment-service/src/main/java/com/deego/shipment/controller/ShipmentController.java`
- `DEE-Go/shipment-service/src/main/java/com/deego/shipment/service/ShipmentService.java`
- `DEE-Go/shipment-service/src/main/java/com/deego/shipment/service/ShipmentTransitions.java`
- `DEE-Go/shipment-service/src/test/java/com/deego/shipment/InstanceHeaderFilterTest.java`
- `DEE-Go/shipment-service/src/test/java/com/deego/shipment/service/ShipmentServiceTest.java`
- `DEE-Go/shipment-service/src/test/java/com/deego/shipment/service/ShipmentTransitionsTest.java`
- `DEE-Go/tracking-service/src/main/java/com/deego/tracking/client/ShipmentClient.java`
- `DEE-Go/tracking-service/src/main/java/com/deego/tracking/controller/TrackingController.java`
- `DEE-Go/tracking-service/src/main/java/com/deego/tracking/service/TrackingService.java`
- `DEE-Go/tracking-service/src/test/java/com/deego/tracking/TrackingScopeTest.java`
- `PROFESSOR_API_VERIFICATION.md`


## Teammate acceptance and Phase 2B

Only record successful live outcomes after actual observation (retain LIVE_VERIFICATION_REQUIRED until then). Record method/path/role, expected/actual HTTP status, response contract and any blocker for every Gateway case. Do not print tokens. Verify invalid credentials/tokens, cross-organization/branch access, manager-only decisions and authenticated decision actor, rejected invalid resource references, held/closed state rules and controlled transaction rollback. The supplied verifier is a smoke script, not complete security coverage.

No automatic cleanup/delete command is provided. Stop only this run's resources with Stack.ps1 -Action Stop -EnableLocalDemo in the owning session; inspect any retained containers manually. No Docker down/prune, volume removal or database reset was added. Docker startup/refusal execution previously rejected by automatic review was not retried to bypass that policy.

Resolve remaining Phase 2A scope contracts and finish live acceptance before Phase 2B operational frontend integration. Then integrate shipment writes -> tracking/warehouse -> fleet/routes -> incident decisions -> notifications/reports. Preserve the stable backend-free professor Demo Mode. No mobile development.
