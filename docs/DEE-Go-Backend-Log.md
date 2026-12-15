# DEE-Go — Backend feature log

**Date:** 2026-12-12 08:36 (UTC+8)  
**What this is:** The backend as it stands in the tree, before parcels are stamped with a delivering branch. Each feature below has what it does, the rules it enforces, the call, and a short way to use it.

The delay ending was run and passed on 2026-12-10. Invites, email verification, Turnstile, and the account branch rules are compiled and still need a user-service rebuild before those four are treated as checked.

Related: [DEE-Go-PROGRESS.md](./DEE-Go-PROGRESS.md), [DEE-Go-Frontend-Vision.md](./DEE-Go-Frontend-Vision.md).

---

## How to call it

The gateway is `http://localhost:8080`. A frontend path starts with `/api`. The gateway removes that prefix and forwards the rest. The AI routes drop one more prefix, so `/api/ai/plans` arrives at the AI service as `/plans`, and `/api/ai/chats` arrives as `/chats`.

Compose runs with Nacos off. The checks in `DEE-Go/scripts/` call each service port directly and skip the gateway role check. A direct call to ports 8081–8090 does not require a token, except the account, invite, and branch calls on user-service, which read `Authorization: Bearer` themselves.

| Service | Port | Gateway prefix | Service path |
|---|---|---|---|
| api-gateway | 8080 | — | — |
| user-service | 8081 | `/api/auth` | `/auth` |
| shipment-service | 8082 | `/api/shipments` | `/shipments` |
| tracking-service | 8083 | `/api/tracking` | `/tracking` |
| warehouse-service | 8084 | `/api/warehouse` | `/warehouse` |
| fleet-service | 8085 | `/api/fleet` | `/fleet` |
| routing-service | 8086 | `/api/routes` | `/routes` |
| notification-service | 8087 | `/api/notifications`, `/api/webhooks` | `/notifications`, `/webhooks` |
| ai-agent-service | 8088 | `/api/ai` | `/plans`, `/chats` |
| analytics-service | 8089 | `/api/analytics` | `/analytics` |
| simulation-service | 8090 | `/api/simulations` | `/simulations` |

Send `Content-Type: application/json` on a body. A ready service answers `GET /actuator/health` with `{"status":"UP"}`. Right after a container starts, the port can be open before the app is listening.

Through the gateway, every `/api` path except `/api/auth/**` needs `Authorization: Bearer <accessToken>`. The gateway copies the token's role onto `X-Deego-Role` and a positive organization id onto `X-Deego-Organization-Id`. It then asks user-service whether that access session is still live. A logged-out token is 401. If user-service cannot be reached, the gateway returns 503.

Gateway role rules that are in force:

- Opening a shift (`POST /api/fleet/shifts`) allows `COURIER` or `MANAGER`.
- Route posts, including proposals, allow `MANAGER` or `STAFF`.
- These posts allow `MANAGER` only: warehouse, webhooks, notifications, simulations, and analytics days.
- The gateway also copies `branchId` and the team role from the token onto `X-Deego-Branch-Id` and `X-Deego-Team-Role`, and removes any values the caller sent. A token issued before this change has neither claim, so those headers are absent until the person logs in again.
- Approving, rejecting, revising, applying, or finishing a plan (`POST /api/ai/plans/...` ending in `approve`, `reject`, `apply`, `revise`, or `finish`) allows `MANAGER` only.
- Booking a parcel, reading a parcel, scans, chat, delays, location, and creating a plan accept any logged-in role.
- `STAFF` is a real account role after an invite claim. The gateway lets staff post routes and warehouse work. Webhooks, notifications, simulations, analytics, and plan decisions stay manager-only.

An access token lasts 120 minutes. A refresh token lasts 14 days. Logout revokes both.

---

## Accounts, branches, and mail

An organization has branches. Registering with `organizationName` creates the organization on plan `SMALL`, one main branch named Main, one team named Main, and puts that user on the team as `OWNER`. The token's `role` stays the role sent at register (`CUSTOMER`, `COURIER`, or `MANAGER`). The team role `OWNER` is separate and is what invite and account checks use. Public register still accepts those three roles so the existing scripts can sign people up. Only owners are meant to use it once that is enforced.

Customers, in the product sense, do not need an account. A parcel stores the recipient name and address. That lookup is `GET /shipments/{trackingNo}`. There is no customer login product yet, and the label is a path, not a PDF.

### Register, login, session

**What it does.** Creates a user, signs them in, rotates the refresh token, and logs them out.

**Requirements.** Email must be new. Password is 6–72 characters. Role is `CUSTOMER`, `COURIER`, or `MANAGER`. `organizationName` is optional. When `TURNSTILE_SECRET` is set, `turnstileToken` is required and is checked with Cloudflare. A missing or rejected token is 400. If Cloudflare cannot be reached, register is 503. An empty secret skips the check. Login works while `emailVerified` is false. A disabled account cannot log in.

| Call | Body | Result |
|---|---|---|
| `POST /auth/register` | `email`, `password`, `fullName`, `role`, optional `organizationName`, optional `turnstileToken` | 200 `AuthResponse` |
| `POST /auth/login` | `email`, `password` | 200, or 401 |
| `POST /auth/refresh` | `refreshToken` | 200 with a new pair. The old refresh token is dead. |
| `POST /auth/logout` | `refreshToken`, plus `Authorization: Bearer` | 204. Both tokens stop working. |
| `GET /auth/sessions/{jti}` | none | 204 when that access session is live. The gateway uses this. |

`AuthResponse` contains `accessToken`, `refreshToken`, `tokenType` (`Bearer`), `userId`, `email`, `role`, `organizationId`, `plan`, `branchId`, `teamId`, and `emailVerified`.

**How to use it.** Register with an organization name when this person should own a company. Keep both tokens. Send the access token as `Authorization: Bearer ...` on later gateway calls and on the account calls below. When the access token expires, post the refresh token. After logout, log in again.

### Email verification

**What it does.** Register stores `emailVerified` false and asks Amazon SES to mail a code that lasts 24 hours. The code is not in the HTTP body.

**Requirements.** `POST /auth/verify` with an unknown, expired, or used code is 400. `POST /auth/verify/resend` always returns 200, including for an unknown, disabled, or already verified address, and it does not say whether the account exists. Invite claim marks the email verified and does not send this second mail. Login is not blocked.

| Call | Body | Result |
|---|---|---|
| `POST /auth/verify` | `token` | 204 |
| `POST /auth/verify/resend` | `email` | 200 empty |

**How to use it.** After register, the person enters the code from the mail. Until `DEEGO_MAIL_FROM`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY` are set, the code is stored and the mail call fails. The account still exists.

### Password reset

**What it does.** Stores a 15-minute reset code as a hash and asks SES to mail it. The code is not in the response. A successful reset changes the password and revokes that user's refresh tokens and access sessions.

**Requirements.** `POST /auth/forgot` always returns 200, including for an unknown or disabled account. `POST /auth/reset` with an unknown, expired, or used code is 400. Password is 6–72 characters.

| Call | Body | Result |
|---|---|---|
| `POST /auth/forgot` | `email` | 200 empty |
| `POST /auth/reset` | `token`, `password` | 204 |

**How to use it.** Ask for a reset, read the code from the mail, then post it with the new password. The same mail settings as verification apply. Until SES is configured, the row is stored and the mail is not accepted.

### Branches, invites, and accounts

**What it does.** The owner opens another branch by inviting its manager. Staff, managers, and couriers join by a claim code. The owner can read every branch in their organization. A manager can read and invite only on their own branch. Deactivating a staff or courier account stops the login and leaves them on the team.

**Requirements.**

- Creating a branch is owner-only. The body needs `name`, `managerEmail`, and `managerName`. A duplicate name in the organization is 409. The new branch is not the main branch. It gets one team of the same name and one pending `MANAGER` invite. The main branch rejects a manager invite.
- `POST /auth/invites` accepts role `MANAGER`, `STAFF`, or `COURIER`. The owner may invite to any branch in the organization. A manager may invite `STAFF` or `COURIER` onto their own branch only. Staff, couriers, and someone with no team are 403. Another organization's branch is 403. An unknown branch is 404. A second pending or seated manager on a non-main branch is 409. An email that already has an account is 409. A new invite revokes older pending invites for that same email.
- The claim code is 32 random bytes, stored as a SHA-256 hash, and lasts 7 days. It is mailed with the subject "You've been invited to DEE-Go" and is not in the response. A bad, expired, or non-pending code is 400. Password is 6–72 characters. Claim creates the user with that role, `emailVerified` true, membership in the organization, and a seat on the team, then signs them in. A `COURIER` claim also asks fleet to open a courier row. If fleet is down, the claim still succeeds.
- Listing branches requires a login. The owner sees every branch. A manager sees their own. Staff, couriers, and another organization are 403. An unknown organization is 404.
- Listing accounts requires a login and returns seated people only. Pending invites stay on the invite list. The owner can read every branch. A manager can read their own. The list has `userId`, `email`, `fullName`, `role` (the team role), `enabled`, `branchId`, and `teamId`. It does not include the password.
- Deactivate turns `enabled` false and revokes that user's sessions. The owner can deactivate staff and couriers on any branch in the organization. A manager can deactivate staff and couriers on their own branch. The owner account stays active (400). A manager account stays active until a replacement is chosen (409). Someone outside the organization is 403. An account in another organization, or an unknown id, is 404. An open shift is left as it is. There is no re-enable call yet.
- `POST /auth/accounts/{userId}/move` is owner-only. The body is `branchId`. When the person is the manager of the branch they are leaving, the body also needs `replacementUserId`: an active staff member already on that branch, who becomes the manager. Staff and managers can be moved. The owner cannot (400). A courier cannot on this call (400); a courier moves when the branch is deleted. A manager who arrives on main, or on a branch that already has a manager or a pending manager invite, becomes staff. A manager who arrives on a non-main branch with neither stays the manager. A staff member cannot move onto a branch that has no manager (400). Sessions for the moved person, and for a new manager, are revoked, so the next login carries the new branch. Someone who is not the owner is 403. An unknown account, or an account in another organization, is 404.
- `POST /auth/branches/{branchId}/delete` is owner-only and returns 204. The main branch is 400. `outcome` is `DEACTIVATE` or `MOVE`. Deactivate turns every seated account on that branch off, revokes their sessions, cancels pending invites, and removes the branch. It does not ask for a replacement, because the branch is removed. Move requires `moves`: one `{userId, branchId}` for every seated account, including couriers. A missing account, a person who is not on the branch, or a repeated person is 400. Each destination is another branch in the same organization. A non-main destination must already have a manager, unless the person moving is a manager and that branch has none, in which case they stay the manager. A manager who lands on main or on a branch that already has a manager becomes staff. Couriers stay couriers, and fleet is asked to store the new branch. If fleet is down, the branch is still deleted. Pending invites are cancelled. Another organization's owner is 403. An unknown branch is 404.

| Call | Auth | Body | Result |
|---|---|---|---|
| `GET /auth/organizations/{organizationId}/branches` | Bearer | — | Branch list |
| `POST /auth/branches` | Bearer, owner | `name`, `managerEmail`, `managerName` | The pending manager invite |
| `POST /auth/invites` | Bearer | `branchId`, `email`, `fullName`, `role` | Invite row, no code |
| `GET /auth/branches/{branchId}/invites` | Bearer, owner or that branch's manager | — | Pending invites |
| `POST /auth/invites/claim` | none | `token`, `password` | `AuthResponse` |
| `GET /auth/branches/{branchId}/accounts` | Bearer | — | Seated accounts |
| `POST /auth/accounts/{userId}/deactivate` | Bearer | — | The account with `enabled` false |
| `POST /auth/accounts/{userId}/move` | Bearer, owner | `branchId`, and `replacementUserId` when moving a manager | The account on the new branch |
| `POST /auth/branches/{branchId}/delete` | Bearer, owner | `outcome` `DEACTIVATE` or `MOVE`. For `MOVE`, `moves` of `{userId, branchId}` | 204. The branch is gone |

An invite response has `id`, `organizationId`, `branchId`, `teamId`, `email`, `fullName`, `role`, `status` (`PENDING` until claimed), and `expiresAt`.

**How to use it.** Register the owner. Post a branch with the manager's name and email. The manager claims with the code from the mail and a password. The owner, or that manager, invites staff and couriers the same way. Read `GET .../accounts` to see who has claimed. Post deactivate when a staff member or courier should lose the login. To move a manager, post the destination branch and the staff member who will manage the branch they are leaving. To delete a branch, post `DEACTIVATE` or `MOVE`. `MOVE` names a destination for every seated account. The main branch is not deleted. After a move, that person logs in again.

### Plans

A new organization is stored as `SMALL`. Login and register return that value as `plan`. The intended limits are below. No call checks them, and there is no payment step.

| Plan | Intended limits |
|---|---|
| `SMALL` | Book a parcel, open the label path, and track it. |
| `GROWING` | Those, plus opening a branch, inviting people, posting a day report, and sending customer email. |
| `LARGER` | Those, plus registering a webhook. |

Bulk create, the partner API, and rate limits are not part of this table. They are not built.

---

## Parcels

**What it does.** Books a shipment, returns a tracking number, and keeps a status. The label URL is a stub path, not PDF bytes. `organizationId` is the shipper organization. `branchId` is the delivering branch. Older rows, and a direct call that omits the branch, leave `branchId` empty.

**Requirements.** Sender name and address, and recipient name, phone, and address, are required. Through the gateway, `organizationId` in the body is replaced by the organization on the token when that header is present. Status values are `CREATED`, `AT_WAREHOUSE`, `SORTED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `FAILED`, `RESCHEDULED`, `DELAYED`, and `CANCELLED`. A new shipment starts at `CREATED`. `pickup` is `READY` or `HELD`. Omitting it stores `READY`. `HELD` requires `holdReason`, at most 64 characters. A held parcel stays off `GET /shipments?pickup=READY`. Releasing it sets `pickup` back to `READY` and clears the reason. The status does not change. A closed parcel cannot be released. `DELIVERED`, `FAILED`, and `CANCELLED` are closed. Repeating the same closed status returns the row. A different status on a closed shipment is 409. Setting a held parcel to `OUT_FOR_DELIVERY` is 409. When the gateway sends an organization id, a status change, release, or cancel for another organization's parcel is 403. A direct call with no organization header does not check the organization. Tracking numbers look like `DG20261212-4821`. Older rows are `READY`.

| Call | Body | Result |
|---|---|---|
| `POST /shipments` | `organizationId`, `senderName`, `senderAddress`, `recipientName`, `recipientPhone`, `recipientAddress`. Optional: `pickup` (`READY` or `HELD`), `holdReason`, `branchId`, `customerUserId`, `externalOrderNo`, phones, coordinates, `warehouseId` (defaults to 1), `weightKg`, `notes`, `promisedStart`, `promisedEnd` | The shipment, including `trackingNo`, `pickup`, `branchId`, and `labelUrl` |
| `GET /shipments?branchId=` | Optional `pickup=READY` or `pickup=HELD` | Shipments on that branch. `pickup=READY` is the courier's list. Through the gateway the owner may name any branch in the organization. A manager, staff member, or courier sees their own. Omit `branchId` to list the caller's branch. |
| `POST /shipments/{trackingNo}/release` | — | `pickup` becomes `READY` and `holdReason` is cleared. Status stays as it was. |
| `GET /shipments/{trackingNo}` | — | The shipment, or 404. Another organization is 403. The owner may read any branch. |
| `GET /shipments/{trackingNo}/label` | — | The same shipment row. The URL is `/labels/{trackingNo}.pdf` and no file is stored. |
| `PATCH /shipments/{trackingNo}/status` | `status` | Updated row |
| `POST /shipments/{trackingNo}/cancel` | — | Status `CANCELLED` |

**How to use it.** Book the parcel through the gateway. Leave `pickup` off, or send `READY`, when a courier may take it. Send `HELD` and a reason when they may not. The branch stored is the caller's branch, so an owner books on main. Naming another branch is 403. Keep `trackingNo`. `labelUrl` is `GET /labels/{trackingNo}.pdf`, a one-page PDF for the caller's organization. The courier's list is `GET /shipments?pickup=READY`. `POST /shipments/{trackingNo}/release` puts a held parcel on that list. An arrival or a sort does not. Prefer scans to move the status, because a scan also writes history and an in-app message. Use cancel when the parcel is on a branch the caller may change. A scan from tracking does not send a team role, so it can still move the status. A pickup scan on a held parcel is refused. Through the gateway, shipment has two copies. Once Nacos is healthy, the gateway asks the registry for them. The response header `X-Deego-Instance` is `shipment-1` or `shipment-2`. Port 8082 is only `shipment-1`. A scan can land on either copy.

---

## Tracking

**What it does.** Appends a scan and, when the shipment exists, moves its status. Each stored scan publishes `parcel-status-changed`. Notification-service writes an in-app `WS` message whose template is `SCAN_` plus the event type. If the broker is down, tracking writes that message directly.

**Requirements.** `trackingNo` and `eventType` are required. Event types that move the shipment:

| Event | Shipment status |
|---|---|
| `BOOKED` | `CREATED` |
| `ARRIVED` | `AT_WAREHOUSE` |
| `SORTED` | `SORTED` |
| `PICKED_UP` or `OUT_FOR_DELIVERY` | `OUT_FOR_DELIVERY` |
| `DELIVERED` | `DELIVERED` |
| `FAILED` | `FAILED` |
| `DELAYED` | `DELAYED` |
| `RESCHEDULED` | `RESCHEDULED` |

A scan on a shipment that is `DELIVERED`, `FAILED`, or `CANCELLED` is 409 and is not stored. `PICKED_UP` or `OUT_FOR_DELIVERY` on a held parcel is 409 and is not stored. An arrival or a sort on a held parcel is still stored. If the shipment does not exist yet, the scan is still stored. Optional fields: `occurredAt`, `actorType` (`CUSTOMER`, `COURIER`, `WAREHOUSE`, `SYSTEM`, `SIM`), `actorId`, `lat`, `lng`, `failureReason`, `mediaRef`, `payloadJson`. `FAILED` is terminal. A later reschedule is rejected.

| Call | Body | Result |
|---|---|---|
| `POST /tracking/events` | `trackingNo`, `eventType`, plus the optional fields | The stored event |
| `GET /tracking/{trackingNo}` | — | Events in time order |

**How to use it.** After booking, post `BOOKED` if you want that scan in the history. Warehouse arrive and sort already post their own scans. A courier posts `OUT_FOR_DELIVERY` and then `DELIVERED` or `FAILED`. Read the history for the public tracking page.

---

## Warehouse

**What it does.** Opens a dock, records an arrival, and sorts a parcel onto a route code. The dock stores the delivering branch. Arrive posts a tracking event `ARRIVED`. Sort posts `SORTED`. Both of those also move the shipment and write the in-app scan message.

**Requirements.** Through the gateway these posts allow `MANAGER` or `STAFF`. Opening a warehouse needs `code`, `name`, and `address`. Optional `lat`, `lng`, `organizationId`, and `branchId`. Through the gateway the branch is the caller's, and naming another branch is 403. Arrive and sort are allowed only on a dock the caller may change. The owner can read every branch. A call with no team role may omit the branch. Arrive needs `trackingNo` and can name `warehouseId`. Sort needs `trackingNo` and `routeCode`, and can name `waveCode` and `warehouseId`.

| Call | Body | Result |
|---|---|---|
| `POST /warehouse` | `code`, `name`, `address`, optional `branchId`, `organizationId` | The warehouse, including `branchId` |
| `GET /warehouse?branchId=` | — | Docks on that branch. The owner may name any branch in the organization. |
| `POST /warehouse/arrivals` | `trackingNo`, optional `warehouseId` | The arrival |
| `POST /warehouse/sorts` | `trackingNo`, `routeCode`, optional `waveCode`, `warehouseId` | The sort |
| `GET /warehouse/parcels/{trackingNo}` | — | That parcel's dock record. The owner may read another branch. |
| `GET /warehouse/backlog` | optional `warehouseId` | Parcels waiting at the dock |

**How to use it.** Open the dock once. It is stored on the caller's branch. When a parcel reaches it, post an arrival, then a sort with the route code the floor is using. Read the backlog for what has arrived and not left.

---

## Fleet

**What it does.** Opens a courier row for a user, opens a van, starts a shift, stores the latest GPS point in Redis, and records a delay on the open shift. Clearing a delay restores the van and asks the AI service to finish that incident.

**Requirements.** A courier is one row per `userId`. If that user already has a row, the same row comes back. A vehicle needs `plateNo`. Optional `capacity`. A shift needs `courierId` and `vehicleId`. A second shift while one is `ACTIVE` is 409. Through the gateway, only `COURIER` or `MANAGER` may open a shift. Location needs `lng` and `lat`. A delay reason is `BREAKDOWN`, `TRAFFIC`, or `OTHER`. The courier must be on a shift. A second report while one is still open returns the open incident. `BREAKDOWN` sets the van to `BROKEN`. `detail` is optional and at most 512 characters. Clear is safe to call twice. The first clear sets `clearedAt` and, if the van was `BROKEN`, sets it to `IN_USE` when the shift is still `ACTIVE`, otherwise `AVAILABLE`. Clear then calls `POST /plans/incidents/{id}/finish` on the AI service. If that service is down, the van is still restored. A new delay stores the courier's branch when the report does not name one. A courier can report and clear a delay on their own branch. The owner can read every branch and can clear only their own, which is main. A call with no team role may omit the branch. When a branch delete moves a courier, user-service calls `POST /fleet/couriers/relocate` on the fleet port with `userId`, `branchId`, and `organizationId`. The gateway answers 403 for that path. A call that sends a team role is also 403. If the courier row is missing, or fleet is down, the account move still stands.

| Call | Body | Result |
|---|---|---|
| `POST /fleet/couriers` | `userId`, optional `organizationId`, `branchId`, `employeeNo`, `phone` | The courier. Through the gateway the branch is the caller's. A courier claim sends the invite's branch. |
| `GET /fleet/couriers?branchId=` | — | Couriers on that branch. The owner may name any branch in the organization. |
| `POST /fleet/vehicles` | `plateNo`, optional `capacity` | The van |
| `POST /fleet/shifts` | `courierId`, `vehicleId` | The shift |
| `POST /fleet/couriers/{id}/location` | `lng`, `lat` | The stored point |
| `GET /fleet/couriers/{id}/location` | — | The latest point |
| `POST /fleet/delays` | `courierId`, `reason`, optional `detail`, `branchId`, `organizationId` | The incident, including `branchId` |
| `GET /fleet/delays/{id}` | — | That incident. The owner may read another branch. |
| `GET /fleet/delays?vehicleId=` | — | Incidents for that van, newest first |
| `GET /fleet/delays?branchId=` | — | Incidents on that branch. The owner may name any branch in the organization. |
| `POST /fleet/delays/{id}/clear` | — | The cleared incident |

**How to use it.** After a courier claims an invite, fleet already tries to open their row. Otherwise post it with their `userId`. Open a van, start the shift, and post location as the van moves. On a problem, post a delay and keep the returned `id`. That id is the incident id for a plan. Clear it when the van is back to work. Clearing also closes the plan side, described next.

---

## Routes

**What it does.** Stores an ordered stop list for a courier on a date, and a stand-in map line. It is not road geometry. A delay proposal is the same kind of route, held until it is applied. Applying an approved proposal replaces the live route.

**Requirements.** Through the gateway, these posts allow `MANAGER` or `STAFF`. A route needs `courierId`, `serviceDate` (`YYYY-MM-DD`), and a non-empty `trackingNos` list in stop order. A proposal also needs `delayPlanId`. Apply is what makes a proposal the live route. The second apply of an already approved proposal returns the stored route and does not notify again. After a successful apply, each open parcel on the route gets a `DELAY_APPROVED` in-app message and a `DELAYED` scan. Parcels that are missing, already `DELAYED`, or `DELIVERED`, `FAILED`, or `CANCELLED` are skipped. Parcels left off the new route keep their status.

| Call | Body | Result |
|---|---|---|
| `POST /routes` | `courierId`, `serviceDate`, `trackingNos`. Optional `branchId` and `organizationId` | The route, including its id and `branchId`. Through the gateway the branch is the caller's. Staff and managers may post. |
| `GET /routes?branchId=` | — | Routes on that branch. The owner may name any branch in the organization. |
| `GET /routes/{id}/map` | — | Stops and the stand-in line |
| `POST /routes/proposals` | `delayPlanId`, `courierId`, `serviceDate`, `trackingNos` | The proposal |
| `GET /routes/proposals/{id}` | — | The proposal |
| `POST /routes/proposals/{id}/apply` | — | The applied proposal |

**How to use it.** For an ordinary day, post the route and read `GET /routes/{id}/map` for the line on the screen. The stored branch is the caller's branch. For a delay, do not call apply yourself. Approve the plan and then `POST /plans/{id}/apply`. That call creates the proposal and applies it. If the proposal has no branch, routing copies the branch from the first parcel that has one.

---

## Delay plans

**What it does.** Holds a pending plan for one delay incident. The manager can ask for other stop orders, edit the order, approve one, and apply it. Clearing the delay finishes the incident: delayed parcels on the applied route go back to `OUT_FOR_DELIVERY`, and a new plan for that incident is refused.

**Requirements.** Creating a plan needs `incidentId`, `reason`, and a non-empty `trackingNos` list. Optional `manual: true` stores the caller's order with source `MANUAL`. While a suggestion set is still pending, a manual plan is 409. After the incident is closed, a new plan is 409. An open suggested plan is returned if you post again without `manual`. Suggestions are other orders of the same parcels, up to three, not map ETAs or a model ranking.

Reject needs `anotherSuggestion`. The plan must still be pending, otherwise 409. `true` stores a new pending plan with the other orders. If no unused order remains, or the list has one parcel, the current plan stays pending and the call is 409. `false` marks the plan `REJECTED` and leaves parcel status unchanged.

Revise replaces the stop order on a pending plan, clears suggestions, sets source `MANUAL`, and leaves it pending. Revising a plan that is not pending is 409.

Approve needs `suggestionIndex` when more than one suggestion is stored. One suggestion is chosen automatically when the index is omitted. A bad index is 400. Approve of an already approved plan only records the chosen index.

Apply requires an approved plan and a body with `courierId` and `serviceDate`. If no order was chosen, apply is 409. A second apply returns the route already stored.

Finish is what clear calls. It is also `POST /plans/incidents/{incidentId}/finish` and returns 204. Parcels this incident set to `DELAYED` go back to `OUT_FOR_DELIVERY` with one `DELAY_CLEARED` message and one scan. Plans that were never applied are rejected. A later plan for that incident is 409. Calling finish again does not add a second scan. Through the gateway, approve, reject, revise, apply, and finish are manager-only. Creating and reading a plan are any logged-in user. Fleet calls finish on port 8088, not through the gateway.

| Call | Body | Result |
|---|---|---|
| `POST /plans` | `incidentId`, `reason`, `trackingNos`, optional `manual` | The plan |
| `GET /plans/{id}` | — | The plan, including `source`, `suggestions`, and `selectedSuggestion` |
| `POST /plans/{id}/reject` | `anotherSuggestion` (`true` or `false`), optional `decidedByUserId` | The rejected plan, or the new suggestion plan |
| `POST /plans/{id}/revise` | `trackingNos` | The pending manual plan |
| `POST /plans/{id}/approve` | optional `suggestionIndex`, optional `decidedByUserId` | The approved plan |
| `POST /plans/{id}/apply` | `courierId`, `serviceDate` | The plan, now tied to the new route |
| `POST /plans/incidents/{incidentId}/finish` | — | 204 |

On the gateway those paths are `/api/ai/plans/...`.

**How to use it.** Report the delay and keep the incident id. Post a plan with the tracking numbers still on the van. Show the suggestions. If the manager wants another set, reject with `anotherSuggestion: true`. If they want their own order, reject with `false`, then either revise the pending plan or post a new plan with `manual: true`. Approve with the chosen index, then apply with the courier and the date. When the delay is over, clear it on fleet. That restores the van and finishes the incident.

---

## Chat

**What it does.** Stores one open session and answers three kinds of turn. `ANSWER` looks up a tracking number of the form `DG` plus 8 date digits, a hyphen, and 4 digits, the phrase "late today", or the phrase "stops left". "Stops left" names the courier with the most pending stops on today's routes. Pending means not done and not skipped. A tie goes to the smaller courier id. A later turn in that same chat can say "it" or "that parcel" and mean the last tracking number. "Cancel" or "release" asks first. "Yes" then cancels or releases that parcel. "No" changes nothing. "That's all" ends the chat, and a later turn does not look anything up or change a parcel. There is no list of old chats. When `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL` are all set, `ANSWER` first asks that model to choose one of those actions. The model does not write the reply. No key, a failed call, or an unusable choice keeps the wording match. `GUIDE` and `PREPARE` return a fixed sentence and do not call the model.

**Requirements.** Start needs `userId` and `message`. Optional `organizationId` and `mode` (`ANSWER`, `GUIDE`, or `PREPARE`). A missing mode is `ANSWER`. A later message needs `message` and can change `mode`. "Late today" reads analytics for the container's current date, not the list of `DELAYED` shipments. An unknown tracking number is a sentence saying it was not found. A missing day report is "No report is stored for today."

| Call | Body | Result |
|---|---|---|
| `POST /chats` | `userId`, `message`, optional `organizationId`, `mode` | The session and the first reply |
| `GET /chats/{id}` | — | The session and its messages |
| `POST /chats/{id}/messages` | `message`, optional `mode` | The new turn |

Gateway paths are `/api/ai/chats` and `/api/ai/chats/{id}/messages`. Any logged-in user may call them. The service does not yet hide parcels by organization.

**How to use it.** Open a session with the user's id and their sentence. Keep sending turns to that same chat. If the sentence contains a tracking number, the reply is that parcel's status. "Where is it?" repeats the status of the parcel already mentioned. "Cancel it" or "Release it" waits for "yes" or "no". "That's all" finishes the chat. If it contains "late today", the reply is the late count from today's analytics row. If it contains "stops left", the reply names the courier with the most pending stops today, or says nobody has any. Leave `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL` empty until a model should read other wording for those same actions. `AI_BASE_URL` is the API root, such as `https://api.openai.com/v1`. `GUIDE` and `PREPARE` still do not change a parcel. Chat does not book a parcel, reschedule one, or write a route or a plan.

---

## Notifications

**What it does.** Stores a message for a target, usually a tracking number. `EMAIL` is sent with Amazon SES. `WS`, `SMS`, and `WEBHOOK` are stored as `SENT` immediately. SMS is not handed to a phone provider. Scans write `WS` rows themselves.

**Requirements.** Through the gateway, the post is manager-only. `channel` is `SMS`, `EMAIL`, `WS`, or `WEBHOOK`. `target` and `payloadJson` are required. `templateKey` is optional and becomes the email subject, or "DEE-Go" when it is blank. An email is `SENT` with `sentAt` only after SES accepts it. A missing from-address or a rejected send is `FAILED`, `sentAt` is null, and the call still returns the row.

| Call | Body | Result |
|---|---|---|
| `POST /notifications` | `channel`, `target`, `payloadJson`, optional `templateKey` | The row |
| `GET /notifications?target=` | — | Rows for that target |

**How to use it.** Read `GET /notifications?target={trackingNo}` for the in-app thread, including `SCAN_...`, `DELAY_APPROVED`, and `DELAY_CLEARED`. Post an `EMAIL` row when a person should receive mail. Until the SES settings are present, that row is `FAILED`.

---

## Partner webhooks

**What it does.** Registers a partner URL, signs a payload with HMAC-SHA256, and POSTs it. A reachable failure can be retried up to 3 attempts. A 4xx stays final. A delivery that already went out is not posted twice.

**Requirements.** Through the gateway, these posts are manager-only. Register needs `organizationId`, `url`, `secret`, and `eventTypes` (comma-separated names). Queue needs `eventType` and `payloadJson`. The partner request carries `X-Deego-Event` and `X-Deego-Signature`. The signature is hex HMAC-SHA256 of the raw body using the endpoint secret. Retry of a delivery that cannot be tried again returns the stored row.

| Call | Body | Result |
|---|---|---|
| `POST /webhooks` | `organizationId`, `url`, `secret`, `eventTypes` | The endpoint |
| `GET /webhooks?organizationId=` | — | Endpoints for that organization |
| `POST /webhooks/{id}/events` | `eventType`, `payloadJson` | The delivery, including whether the POST landed |
| `POST /webhooks/deliveries/{id}/retry` | — | The delivery after another attempt |

**How to use it.** The partner registers the URL and the event names they want. When something happens, post an event to that endpoint id. They verify `X-Deego-Signature` with their secret. If the delivery failed for a reason that can be tried again, post retry.

---

## Analytics

**What it does.** Stores the counts the caller sends for one calendar day. Posting the same day replaces those counts. It does not read shipment, fleet, or warehouse.

**Requirements.** Through the gateway, the post is manager-only. `day` is `YYYY-MM-DD`. `delivery` needs `delivered`, `onTime`, `late`, and `failed`. `fleet` needs `activeCouriers`, `stopsCompleted`, and `incidents`. `warehouse` needs `arrived`, `sorted`, and `backlogPeak`. Every count is a whole number of zero or more. Chat's "late today" reads `delivery.late` for the container's current date.

| Call | Body | Result |
|---|---|---|
| `POST /analytics/days` | `day`, `delivery`, `fleet`, `warehouse` | The stored day |
| `GET /analytics/days/{day}` | — | That day, or 404 |

**How to use it.** Post the day's numbers from the console. Read the same path to show the report. Treat the numbers as entered by the caller until analytics is wired to the other databases.

---

## Simulation

**What it does.** Two demo runs. `POST /simulations` writes a scripted story with fixed ids and does not create a real parcel. `POST /simulations/live` registers a shipper and a courier, books a real parcel, arrives and sorts it, opens a shift and a route, reports a breakdown, and leaves a pending plan.

**Requirements.** Through the gateway, both posts are manager-only. The scripted run accepts an empty body or `{"scriptVersion":"demo-1"}`. Any other script name is 400. The live run takes no body. Each run returns its id, status (`COMPLETED` or `FAILED`), and the step log. A failed live step is stored on the run rather than returned as an HTTP error.

| Call | Body | Result |
|---|---|---|
| `POST /simulations` | optional `scriptVersion` | The scripted run |
| `POST /simulations/live` | — | The live run, including the real tracking number and plan id in the steps |
| `GET /simulations/{id}` | — | That run |

**How to use it.** Use the scripted run for a button that only needs a story. Use the live run when the rest of the stack is up and you want a real parcel sitting on a pending plan. Then approve and apply that plan with the calls above.

---

## One parcel, end to end

1. `POST /auth/register` with an organization name. Keep `accessToken`, `organizationId`, `branchId`, and `userId`.
2. `POST /shipments` with that organization and the recipient. Keep `trackingNo`.
3. `POST /warehouse` once, then `POST /warehouse/arrivals` and `POST /warehouse/sorts` for the parcel.
4. `POST /fleet/couriers` with the courier's `userId`, `POST /fleet/vehicles`, `POST /fleet/shifts`.
5. `POST /routes` with the courier, today's date, and the tracking number. `GET /routes/{id}/map` for the line.
6. `POST /fleet/couriers/{id}/location` as the van moves.
7. `POST /tracking/events` with `OUT_FOR_DELIVERY`, then `DELIVERED` or `FAILED`.
8. On a problem before delivery: `POST /fleet/delays`, then `POST /plans` with the incident id and the tracking numbers. Reject, revise, or approve, then `POST /plans/{id}/apply`.
9. `POST /fleet/delays/{id}/clear` when the delay is over.
10. `GET /tracking/{trackingNo}` and `GET /notifications?target={trackingNo}` for the history the screen shows.

Through the gateway, put `/api` in front of each path, and `/api/ai` in front of `/plans` and `/chats`. Send the bearer token on every call except `/api/auth/**`.

---

## Activity

**What it does.** Stores one line each time a person signs in, signs out, changes a password, opens a branch, invites someone, claims an invite, deactivates an account, moves an account, deletes a branch, books, releases, or cancels a parcel, changes a parcel status themselves, scans a parcel, opens a dock, arrives or sorts a parcel, creates a route, applies a proposal, reports or clears a delay, or drafts, approves, rejects, revises, or applies a plan. A follow-up one service makes after that action, such as a scan updating the parcel status, is not a second line. GPS points stay on the shift trail.

**Requirements.** The gateway adds `X-Deego-User-Id` from the token and removes any copy the client sent. A direct call with no user id stores the line with an empty actor. The line keeps the time, organization, branch, user id, team role, action, target, and a short detail. It does not keep a password, an invite code, or a reset code. A move writes one line on the branch the person left and one on the branch they joined. If the log call fails, the original action still stands.

**Endpoints**

| Call | What it returns |
|---|---|
| `GET /auth/activity?day=&branchId=` | The lines for that day. An owner sees the organization, and `branchId` narrows it. A manager sees only their branch. Staff, couriers, and someone outside the team get 403. A missing day is 400. |
| `POST /auth/activity` | Used by the other services on port 8081. The gateway answers 403 for `POST /api/auth/activity`. |

Through the gateway, the read is `GET /api/auth/activity`.

---

## What the day shows

These reads are filled by the scans, the shift, and the dock. The stored day report from `POST /analytics/days` is unchanged. `GET /analytics/days/{day}/derived` asks the other services and does not replace that stored row.

| Call | What it returns |
|---|---|
| `GET /shipments/summary?day=` | Delivered, on time, failed, and late for that date. Late means the promise fell on that day and the delivery was after it, or the window has passed and the parcel is still open. A cancelled parcel is not late. `deliveredAt` is set when a `DELIVERED` or `FAILED` scan is stored. |
| `POST /tracking/events` with `FAILED` | Needs `failureReason` (at most 64 characters). Optional `mediaRef`. Both are on the event and in the in-app scan message. |
| `GET /fleet/couriers/{id}/trail` | Each position stored during the shift, oldest first. The latest point is still `GET .../location`. |
| `GET /fleet/delay-summary?day=` | How many delays started that day, the minutes they lasted, and the same split by reason. Clearing a delay stores `durationMinutes`. |
| `GET /warehouse/parcels/{trackingNo}` | `arrivedAt`, `sortedAt`, and `dwellMinutes` from arrival to sort. |
| `GET /warehouse/flow?day=` | Arrivals, sorts, parcels still waiting, and the average wait. Optional `warehouseId`. |
| `GET /routes/load?courierId=&serviceDate=` | Pending, done, and skipped stops, plus the parcels' weight. A `DELIVERED` or `FAILED` scan marks the matching stop done and stores the arrival time. |
| `GET /fleet/couriers/{id}/load` | That weight and stop count beside the van's capacity for the courier's open shift. |
| `GET /routes/summary?day=` | Stops marked done that day. |
| `GET /routes/pending?day=` | The courier with the most stops that are not done and not skipped. A tie uses the smaller courier id. Nobody pending returns an empty courier and zero. |

Through the gateway, put `/api` in front of the path. Chat's "late today" uses the parcel summary when that count is above zero. Otherwise it still reads the stored day report, which is what the existing checks expect.

---

## Partner API

**What it does.** A logged-in caller books, reads, and reschedules parcels for their own organization. The organization comes from the login. A supplied organization id is ignored. The label call returns the path already stored on the parcel. A delivered, failed, or cancelled parcel cannot be rescheduled. Another organization's parcel is refused. The reply has no courier location. These calls do not post a webhook.

**Requirements.** A bearer token. A caller with no organization is refused. Plan limits are not checked.

**How to use it.** Through the gateway, `POST /partner/v1/shipments` takes the same parcel fields as a booking. `GET /partner/v1/shipments/{trackingNo}` reads that parcel. `GET /partner/v1/shipments/{trackingNo}/label` returns `trackingNo` and `labelUrl`. That path, `GET /labels/{trackingNo}.pdf`, returns the one-page PDF. `POST /partner/v1/shipments/{trackingNo}/reschedule` sends `promisedEnd`, and may send `promisedStart`. The start must not fall after the end.

---

## Not built yet

- Turning a deactivated account back on is not built.
- Public register is not limited to owners. Login is not blocked on an unverified email.
- Plan limits are written and not enforced. There is no payment step.
- Nacos is up for the check on 2026-12-12. Its tables are in the existing MySQL. A normal compose up does not start it. The gateway asks the registry, and a scan can land on either shipment copy. The activity log and the other fixed calls stay on one address. The other services are one copy.
- Road geometry and the frontend are not built. A stored scan publishes `parcel-status-changed` for the in-app message. A live chat can follow one parcel through a confirmed cancel or release. That is written and still needs a rebuild before it is checked. The label PDF passed on 2026-12-12.
- `POST /analytics/days` still stores the numbers the caller sends. The derived read is separate.
- Direct calls to ports 8082–8090 do not check the token. The gateway does.
