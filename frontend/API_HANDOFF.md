# API-backed workspace handoff

All paths below pass unchanged through the configured Gateway. Scope comes from the authenticated session; no synthetic scope headers are sent. Lists use `?branchId=<session branch>`, and operational DTOs are rejected when their organisation/branch differs from the current session. Backend authorization is mandatory; UI role checks are not a security boundary.

## Connected actions

| Screen/action | Endpoint | UI role / contract |
|---|---|---|
| Login / register | POST /api/auth/login, /api/auth/register | Public; actual AuthResponse session. Registration role CUSTOMER/COURIER/MANAGER. |
| Refresh / logout | POST /api/auth/refresh, /api/auth/logout | refreshToken body; logout also sends current Bearer token. |
| Dashboard / manifest / detail | GET /api/shipments, /api/shipments/{trackingNo} | Assigned MANAGER/STAFF/COURIER workspace; backend remains authoritative. |
| Book shipment | POST /api/shipments | MANAGER/STAFF; senderName, senderAddress, recipientName, recipientPhone, recipientAddress, warehouseId, pickup READY/HELD, trusted organizationId/branchId. Optional holdReason, externalOrderNo, notes, promisedStart/end. Selected warehouse is fetched and scope-checked first. |
| Warehouse locations | GET /api/warehouse | MANAGER/STAFF; read-only scoped locations. |
| Couriers / routes | GET /api/fleet/couriers, GET /api/routes | Scoped reads. No invented route geometry or stop details. |
| Incidents | GET /api/fleet/delays | Scoped reads. |
| Report delay | POST /api/fleet/delays | MANAGER or own COURIER; courierId, reason BREAKDOWN/TRAFFIC/OTHER, detail, organisation/branch. Server requires an active shift; no shift is fabricated. |
| Prepare recovery plan | POST /api/ai/plans | MANAGER; incidentId, reason, trackingNos. Pending proposal only. |
| Inspect plan | GET /api/ai/plans/{id} | Server checks scope; explicit ID lookup because there is no list endpoint. |
| Approve | POST /api/ai/plans/{id}/approve | MANAGER; optional suggestionIndex. Records approval only. |
| Reject | POST /api/ai/plans/{id}/reject | MANAGER; anotherSuggestion:false. |

Requests preserve numeric IDs and backend statuses. Shipment presentation uses explicit CREATED, AT_WAREHOUSE, SORTED, OUT_FOR_DELIVERY, DELIVERED, FAILED, DELAYED, RESCHEDULED and CANCELLED mapping; pickup readiness remains separate. Missing fields show Not provided rather than sample data. LocalDateTime is shown without inventing a timezone.

## Hidden operations and exact backend requirements

- **Receive/sort:** warehouse arrivals/sorts exist, but cross-service shipment ownership is not consistently enforced before mutation. Validate every referenced shipment against JWT organisation/branch and propagate authenticated scope through the tracking service hop; return a scoped result and defined conflict semantics before enabling these controls.
- **Assign/dispatch routes:** route mutations need complete courier and every shipment reference ownership validation, courier availability checks and documented dispatch/status transitions. Provide scoped route-stop/detail contracts for a meaningful map; do not infer coordinates.
- **Apply recovery plan:** `/api/ai/plans/{id}/apply` is distinct from approve. Validate the selected relief courier's organisation, branch and availability, plus all parcel references; define cross-service failure/retry behavior before exposing it. No apply request is issued by approval.
- **Notifications/analytics:** current responses lack sufficient tenant dimensions for safe workspace use. Provide authenticated organisation/branch-scoped contracts before exposing those screens.
- **Public parcel tracking:** Gateway currently requires JWT on tracking paths. A deliberately public, privacy-limited tracking contract and permission rule are required before offering anonymous tracking.
- **Account provisioning:** registration verification needs a supported Turnstile widget/site-key contract when verification is enforced. Branch assignment/invitations remain administrative backend workflows; no sample assignments are manufactured.
- **Plan discovery:** no GET plan collection exists; add a scoped, paginated plan list for discoverability. Current UI accepts an explicit plan ID returned by preparation or the operations team.

## Verification boundaries

Automated tests exercise session restoration, transport errors, single token-refresh behavior, logout races, shipment adaptation, scoped operations, separated approval and cache retirement. Test fixtures are not runtime data. Live verification requires a healthy isolated local Gateway/database and actual role accounts; no production data or externally hosted service should be used. A successful build is not evidence that backend services are live or that the full receive-sort-dispatch-apply workflow is implemented.

## This review's results

- 30 frontend tests passed (including retained test-only synthetic fixture tests), TypeScript lint passed, and production build passed.
- Production entry import-graph test excludes seedData, logisticsApi, demoEngine, demo controls and the removed mode flag. Built JavaScript scan also found no old account domain or walkthrough controls.
- Local Gateway health probe on 127.0.0.1:8080 was refused. No account or backend data was created. Real login success, authenticated reload, role-specific writes, manifest/detail against live data and server logout revocation remain unverified.
- Browser check: API login only; unavailable server produces an error and Retry; mobile 375px login remains readable and reload returns to sign-in. No captured browser console errors. Authenticated operation layouts were not live-reviewed without a backend.
- Build retains the existing non-blocking Vite warning about __dirname/configLoader compatibility.
