# DEE-Go — Build Progress Log

Living notes for the team. Newest updates at the top of each section where useful; dated entries go under **Changelog**.

**Product:** DEE-Go  
**Repo:** `Desktop/ME`  
**Backend:** `ME/DEE-Go`  
**Frontend:** `ME/frontend`  

Related docs:

- [DEE-Go-Project-Brief.md](./DEE-Go-Project-Brief.md) — architecture & backend plan  
- [DEE-Go-Backend-Log.md](./DEE-Go-Backend-Log.md) — current features, rules, endpoints, and how to call them  
- [DEE-Go-Frontend-Vision.md](./DEE-Go-Frontend-Vision.md) — UI / product feel  
- [DEE-Go-Requirements-Analysis.md](./DEE-Go-Requirements-Analysis.md) — requirements scaffold (IDs, status, open questions)  

---

## Today (2026-12-08)

The backend journey for one parcel is in the tree, from the warehouse dock through a signed partner webhook. The live suite was run after the webhook delivery rebuild and passed. Webhook retry is written and compiles. Rebuild `notification-service` and run `test-webhook.sh` before treating retry as checked.

What landed today, in order:

- Warehouse arrive and sort, which write the dock row and ask tracking to record the scan.
- An in-app `WS` message for each stored scan.
- A planned route and a stand-in map polyline.
- Courier, vehicle, shift, and a live GPS point in Redis.
- A breakdown, traffic, or other delay on the open shift. A breakdown marks the van `BROKEN`.
- A pending delay plan. Approve and reject record the decision. Apply is what replaces the courier's route.
- A proposed route. Applying it supersedes the old route and stores one `DELAY_APPROVED` message per parcel.
- A daily analytics report. The caller sends the counts. The same day replaces them.
- A scripted simulation, then a live simulation that books a real parcel and leaves a pending plan.
- Chat `ANSWER` for a tracking number and for "late today". `GUIDE` and `PREPARE` stay fixed sentences.
- Partner webhook register, a signed POST, and a manual retry of a failed delivery (up to 3 attempts).

Startup from the night before is still in force: Nacos stays off unless started with `--profile nacos`, `fail-fast` is false, and tracking can `PATCH` shipment status.

## Ready for the frontend

These calls exist on the service ports. The gateway does not check a token yet, so the UI should call the service ports (or the gateway only after JWT is enforced). Send `organizationId` in the body where the API asks for it. The token from login is not read by the other services.

| Screen idea | Call |
|---|---|
| Register and log in | `POST /auth/register`, `POST /auth/login` on 8081. The reply has `accessToken`, `userId`, `email`, `role`, `organizationId`, `plan`. |
| Book a parcel and open it | `POST /shipments`, `GET /shipments/{trackingNo}` on 8082. `GET /labels/{trackingNo}.pdf` returns the page. |
| Scan history | `POST /tracking/events`, `GET /tracking/{trackingNo}` on 8083. A scan also moves the shipment status. |
| Dock and sort | `POST /warehouse`, `/warehouse/arrivals`, `/warehouse/sorts`, plus parcel and backlog reads on 8084. |
| Today's route and the map line | `POST /routes`, `GET /routes/{id}/map` on 8086. The line is a computed stand-in, not road geometry. |
| Courier, van, shift, GPS | Fleet on 8085, including `POST /fleet/couriers/{id}/location`. |
| Report and clear a delay | `POST /fleet/delays`, clear, and list on 8085. |
| Manager plan | `POST /plans`, approve, reject, and `POST /plans/{id}/apply` on 8088. Apply needs an approved plan. |
| Chat bar | `POST /chats` and follow-up messages on 8088. Parcel status and "late today" are the only looked-up answers. |
| Day report | `POST /analytics/days` and `GET /analytics/days/{day}` on 8089. |
| In-app messages | `GET /notifications?target={trackingNo}` on 8087. |
| Partner webhook settings | `POST /webhooks` and `GET /webhooks?organizationId=` on 8087. Queue and retry are operator calls, not a customer screen. |
| Demo buttons | `POST /simulations` and `POST /simulations/live` on 8090. |

## Not ready for the frontend

- No page is wired. `ME/frontend` is still unused.
- The gateway does not require the JWT, and `lb://` needs Nacos.
- There is no cancel action, and a delivered or failed parcel can still be patched to another status.
- Roles are stored and put on the token. No service checks them.
- Email and SMS are accepted channel names. Nothing is sent. Only `WS` rows and webhook POSTs are real.
- Forgot password, logout, and refresh are not built. `refresh_token` exists in the user schema and is unused.
- Chat does not answer "which courier has the most stops left" or a weekly on-time summary.
- Plan names Small / Growing / Larger are stored and not enforced. `/partner/v1` is not built.
- The map line is not a road. Analytics does not add up the other databases. The chat model call passed on 2026-12-12 with the key empty.

## Code quality — processes that should close

The happy path is connected. A warehouse scan updates tracking, shipment status, and an in-app message. A breakdown can become a plan, and applying that plan replaces the route and writes one delay message. A second apply does not send the message again. A `SENT` webhook is not posted twice. Those rules are in the services and covered by the scripts.

Several processes stop halfway. A later status can still overwrite an earlier one, and the caller's role is never checked.

| Process | What the code does now | What it should do |
|---|---|---|
| Close a delivery | `DELIVERED`, `FAILED`, and `CANCELLED` stay closed. A later scan is rejected and is not stored. A different status is 409. Repeating the same closed status, or cancelling twice, returns the row. Rebuild shipment and tracking before this is live. | A cancel, a successful delivery, and a final failure close the row. Later scans and status patches are rejected. |
| Who may do what | Through the gateway, a customer cannot open a shift, approve a plan, or change another organization's parcel. Warehouse, route, webhook, notification, simulation, and day-report posts are manager-only. Scans, chat, delays, and location still accept any logged-in user. Direct calls to ports 8081–8090 stay open. Rebuild the gateway before this is live. | Each write checks the role and the organization on the token. |
| Login session | Register and login return an access token and a refresh token. Logout revokes both. The gateway rejects a logged-out access token. A token issued before this change has no id and stays valid until it expires. Direct calls to ports 8081–8090 do not check the denylist. Rebuild user-service and the gateway before this is live. | Login, refresh, and logout are one flow. A logged-out access token cannot be used through the gateway. |
| Forgot password | `POST /auth/forgot` stores a 15-minute reset code and asks Amazon SES to mail it. `POST /auth/reset` sets the new password and revokes that user's refresh tokens and access sessions. The code is not in the response. The suite passed. | A user can ask for a reset, set a new password, and the old token stops working. |
| Email | An `EMAIL` notification is sent with Amazon SES. `SENT` is stored only after SES accepts it. A missing from-address or a rejected send is `FAILED`. Scans still write in-app `WS` messages. The suite passed. | An `EMAIL` row is handed to a mail provider and marked `SENT` only after the provider accepts it. |
| Delay all the way through | Rejecting a plan asks for other stop orders or a manual order. Applying the chosen order marks those parcels `DELAYED` and records the scan. Clearing the incident restores the van, returns those parcels to `OUT_FOR_DELIVERY`, and refuses a new plan. The suite passed. | Clearing the incident, rejecting the plan, or finishing the new route leaves one agreed status on the parcel and the van. |
| Counts | Analytics stores the numbers the caller posts. It does not read shipment, fleet, or warehouse. | The day report is derived from those services, or the UI is told the numbers are hand-entered. |

## To-do

We will add to this list as we go. Order is not a promise of the next slice.

**Passed 2026-12-12**

- The rebuild suite passed, including accounts, invites, verification, branch stamps on parcels, routes, couriers, docks, and delays, and moving or deleting a branch.

**Close the processes above**

- Leave `TURNSTILE_SECRET` empty until the widget is on the register form.

**When the SES account is ready**

- Set `DEEGO_MAIL_FROM`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY`. Until then a reset code is stored and the mail call fails, and an `EMAIL` row is `FAILED`.

**Accounts and product, still open**

- Plan limits are written and not enforced. Payment is later. Small books, opens the label, and tracks. Growing also opens a branch, invites people, posts a day report, and sends customer email. Larger also registers a webhook.
- Load balancing. `test-balance.sh` and `test-shipment-tracking.sh` passed on 2026-12-12 with Nacos up. The gateway and a scan can land on either shipment copy.
- Stop times, failure reasons, delay minutes, the shift trail, dock wait, and van load. `test-shipment-tracking.sh`, `test-operations.sh`, and `test-chat.sh` passed after the rebuild on 2026-12-12. The full suite has not been re-run.
- Activity log. Written and compiled. Rebuild the gateway, the account service, shipment, tracking, routing, fleet, warehouse, and the AI service, then run `test-activity.sh`.
- Ready and held bookings. `test-shipment-tracking.sh` and `test-pickup.sh` passed on 2026-12-12.
- Partner API. `test-partner.sh` passed on 2026-12-12. Plan limits stay unenforced.
- Label PDF. `test-label.sh` passed on 2026-12-12. `GET /labels/{trackingNo}.pdf` returns the page.
- Chat model. `test-chat.sh` passed on 2026-12-12 with `AI_API_KEY` empty. A set key may choose a parcel lookup, late today, or neither. The wording match stays when the key is empty.
- Live chat. Written. Rebuild `ai-agent-service`, then run `test-chat.sh`. Leave `AI_API_KEY` empty. A follow-up can say "it", confirm a cancel or a release, and stop with "that's all".
- Which courier has the most stops left. Written. Rebuild `routing-service` and `ai-agent-service`, then run `test-chat.sh`. Leave `AI_API_KEY` empty.
- Road geometry. The derived day read already asks the other services. The stored day report stays the numbers the caller posts.

**Out of this pass until we say otherwise**

- Frontends.

---

## Changelog

### 2026-12-15 11:00 (UTC+8) — scan events on RocketMQ, liveness ignores a slow Nacos

**Status:** Written. Start the nameserver and broker, rebuild `tracking-service` and `notification-service`, then run `test-notification.sh`.

**What it does**

- A stored scan publishes `parcel-status-changed`. Notification-service writes the same in-app `WS` message. A second delivery of the same payload does not insert another row. If the broker is down, the scan still stands and the direct notification call is used.
- Container health uses `/actuator/health/liveness`. A Nacos timeout on port 9848 no longer marks a live service unhealthy. Nacos stays on the `nacos` profile, with the same heap and ports.

### 2026-12-13 16:24 (UTC+8) — which courier has the most stops left

**Status:** Written. Rebuild `routing-service` and `ai-agent-service`, then run `test-chat.sh`. Leave `AI_API_KEY` empty.

**What it does**

- `GET /routes/pending?day=` counts stops that are not done and not skipped, on every route that day. It returns the courier with the most. A tie goes to the smaller courier id. A day with none returns an empty courier and zero.
- Chat treats the words "stops left" like "late today". The replies are `Courier {id} has 1 stop left, the most today.`, `Courier {id} has {n} stops left, the most today.`, and `No courier has stops left today.`
- A set key may choose that action. The model does not write the reply. `GUIDE` and `PREPARE` stay the fixed sentences. A chat that already ended stays finished.

**Verified**

- `mvn -pl routing-service,ai-agent-service -am -DskipTests compile` succeeded. `bash -n` passed on `test-chat.sh`. The containers are not rebuilt yet.

### 2026-12-12 16:33 (UTC+8) — one chat can stay on a parcel

**Status:** Written. Rebuild `ai-agent-service`, then run `test-chat.sh`. Leave `AI_API_KEY` empty.

**What it does**

- The open chat remembers the last tracking number. "It" or "that parcel" uses that number. A new tracking number replaces it.
- "Cancel" and "release" ask first. "Yes" calls the cancel or release that already exists. "No" changes nothing. A closed parcel answers that it is already closed.
- "That's all" answers `All set.` A later turn in that chat answers `This conversation is finished.` and does not look anything up or change a parcel.
- There is no list of old chats. `GUIDE` and `PREPARE` stay the fixed sentences. With no key, the wording match stays. A set key may choose the same actions and still does not write the reply.

**Verified**

- `mvn -pl ai-agent-service -am -DskipTests compile` succeeded. `bash -n` passed on `test-chat.sh`. The container is not rebuilt yet.

### 2026-12-12 16:13 (UTC+8) — a model may choose the chat action

**Status:** Rebuilt. `test-chat.sh` passed with `AI_API_KEY` empty.

**What it does**

- `ANSWER` calls an OpenAI-compatible chat completion only when `AI_BASE_URL`, `AI_API_KEY`, and `AI_MODEL` are all set. The address is the API root. The call adds `/chat/completions`.
- The model may choose a parcel lookup, late today, or neither. It does not write the reply. The existing shipment and analytics calls still do, including the exact late sentences.
- A parcel lookup is used only when the returned tracking number is in the message and matches `DG` plus 8 digits, a hyphen, and 4 digits.
- No key, a failed call, or an unusable choice keeps the wording match: a tracking number, or the words "late today".
- `GUIDE` and `PREPARE` stay the fixed sentences and do not call the model.

**Verified**

- After the rebuild, `test-chat.sh` passed with `AI_API_KEY` empty.

### 2026-12-12 15:59 (UTC+8) — the label path returns a PDF

**Status:** Rebuilt. `test-label.sh` passed.

**What it does**

- `GET /labels/{trackingNo}.pdf` requires a login. The organization comes from the token. Another organization is refused. A missing parcel is not found.
- The file is one page: tracking number, sender name and address, recipient name, phone, and address, and weight. It has no courier location and no barcode.
- The JSON label call still returns the stored path. That path is this file.

**Verified**

- After the rebuild, `test-label.sh` passed.

### 2026-12-12 15:30 (UTC+8) — partner book, track, label path, and reschedule

**Status:** Rebuilt. `test-partner.sh` passed.

**What it does**

- `POST /partner/v1/shipments` books for the organization on the login. A body organization id is ignored. A caller with no organization is refused.
- `GET /partner/v1/shipments/{trackingNo}` returns that organization's parcel. Another organization is refused.
- `GET /partner/v1/shipments/{trackingNo}/label` returns the stored label path. The PDF file is still later.
- `POST /partner/v1/shipments/{trackingNo}/reschedule` sets a new promised window and marks the parcel `RESCHEDULED`. A delivered, failed, or cancelled parcel is refused.
- Plan limits are not checked. A webhook is not posted by these calls.

**Verified**

- After the rebuild, `test-partner.sh` passed.

### 2026-12-12 14:55 (UTC+8) — Nacos on the existing MySQL

**Status:** Passed. `test-balance.sh` and `test-shipment-tracking.sh` passed with Nacos up.

**What it does**

- Nacos stays on the `nacos` profile, so a normal `docker compose up` does not start it. Its tables are loaded into the existing MySQL before the process starts. The heap stays `128m` / `384m` / `128m`. Ports `8848` and `9848` are on `127.0.0.1` only. The apps do not wait for it.
- Compose turns discovery on. The gateway asks the registry. Both shipment copies register as `shipment-service`. A scan can land on either copy. The activity log and the other fixed calls stay on one address.

**Verified**

- After Nacos stayed up, `test-balance.sh` and `test-shipment-tracking.sh` passed. Bookings through the gateway reached both copies, and an arrival moved the parcel to `AT_WAREHOUSE`.

### 2026-12-12 14:39 (UTC+8) — two shipment copies behind the gateway

**Status:** Rebuilt. `test-balance.sh` passed.

**What it does**

- The gateway's shipment list has `shipment-service` and `shipment-service-2`. A booking through the gateway can land on either. The reply header `X-Deego-Instance` names the copy.
- Port 8082 is only the first copy. Tracking and the other services still call that copy. Nacos stays off.

**Verified**

- After the rebuild, `test-balance.sh` passed. Bookings through the gateway reached both `shipment-1` and `shipment-2`.

### 2026-12-12 14:24 (UTC+8) — a booking is ready or held

**Status:** Rebuilt. `test-shipment-tracking.sh` and `test-pickup.sh` passed.

**What it does**

- A new parcel is `READY` unless the booking says `HELD` and gives a reason. The status stays `CREATED`.
- `GET /shipments?pickup=READY` is the list a courier may take. Release clears the hold and leaves the status alone. An arrival does not release it.
- A pickup scan on a held parcel is refused. The delivery scan is still what decides late or on time, against `promisedEnd`.

**Verified**

- After the rebuild, `test-shipment-tracking.sh` and `test-pickup.sh` passed.

### 2026-12-12 10:29 (UTC+8) — an activity log names who did what

**Status:** The code is in the tree. Rebuild the gateway, the account service, shipment, tracking, routing, fleet, warehouse, and the AI service before the suite checks it.

**What it does**

- `activity_log` stores the time, the organization, the branch, the person, the team role, the action, and one line of detail.
- The gateway passes the user id and refuses a public write to the log.
- An owner reads the organization for a day and can narrow it to a branch. A manager reads only their own branch. Staff and couriers cannot open it.
- A move writes a line on the branch the person left and a line on the branch they joined. A scan is one line. The status update that follows it is not a second line.

**Verified**

- `mvn -pl user-service,api-gateway,shipment-service,tracking-service,routing-service,fleet-service,warehouse-service,ai-agent-service -am -DskipTests compile` succeeded. `bash -n` passed on `test-activity.sh`. The containers are not rebuilt yet.

### 2026-12-12 10:17 (UTC+8) — the day is counted from the work

**Status:** Rebuilt. `test-shipment-tracking.sh`, `test-operations.sh`, and `test-chat.sh` passed. The full suite has not been re-run.

**What it does**

- A delivery or a failed attempt stores the time. A parcel is late when its promise was that day and the delivery was later, or the window passed and it is still open.
- A failed scan requires a reason and can carry a media reference. Both go into the in-app message.
- Clearing a delay stores the minutes. The shift keeps each GPS point. The dock shows the wait from arrival to sort. A route shows stops done and the weight next to the van's capacity.
- `GET /analytics/days/{day}/derived` reads those services. The typed day report is unchanged. Chat uses the parcel count when it is above zero, and otherwise the stored report.

**Verified**

- Compile succeeded. After the rebuild, `test-shipment-tracking.sh`, `test-operations.sh`, and `test-chat.sh` passed. The first run was empty replies because the scripts started before Tomcat was listening.

### 2026-12-12 10:01 (UTC+8) — plan limits written, not enforced

**Status:** Recorded. No call checks the plan, and there is no payment step.

**What it does**

- A new organization stays `SMALL`. The token still returns `plan`.
- Small is meant to book, open the label path, and track. Growing adds a branch, invites, a day report, and customer email. Larger adds a webhook. Bulk create, the partner API, and rate limits stay out of this list.

### 2026-12-12 09:53 (UTC+8) — branch work confirmed

**Status:** Passed. No new code in this step.

**Verified**

- The rebuild suite passed: accounts, invites, verification, branch stamps, warehouse and delay branches, and moving or deleting a branch.
- Load balancing is on the open list. Plan limits are the next slice, and they are not written yet.

### 2026-12-12 09:42 (UTC+8) — move an account, or delete a branch

**Status:** The code is in the tree. Rebuild user-service, the gateway, and fleet-service before the suite checks it. Earlier branch stamps still need their rebuild too.

**What it does**

- The owner can move a staff member or a manager to another branch. Moving a manager requires an active staff member on the branch they are leaving, and that person becomes the manager. A manager who arrives on main, or on a branch that already has a manager, becomes staff. A courier is not moved one person at a time.
- Deleting a branch asks for `DEACTIVATE` or `MOVE`. Deactivate turns every seated account off. Move names a destination for each of them, including couriers, and fleet is asked to store the courier's new branch. The main branch is not deleted. Pending invites for the deleted branch are cancelled. Sessions are revoked, so the next login carries the new branch.
- The gateway refuses `POST /api/fleet/couriers/relocate`. User-service calls that path on the fleet port after the delete is saved.

**Verified**

- `mvn -pl user-service,fleet-service,api-gateway -am -DskipTests compile` succeeded. `bash -n` passed on `test-branch-people.sh`. The containers are not rebuilt yet. A seated manager is not in that script, because the claim code stays in the email.

### 2026-12-12 09:23 (UTC+8) — docks and delays carry a branch

**Status:** The code is in the tree. Rebuild the gateway, warehouse-service, and fleet-service before the suite checks it. The earlier branch stamps still need their rebuild too.

**What it does**

- A warehouse stores the delivering branch. Opening one through the gateway stores the caller's branch. Arriving and sorting check that branch. The owner can read a dock on every branch and can change only their own, which is main. Staff may post warehouse work through the gateway.
- A delay stores the courier's branch when the report does not name one. A courier can report and clear a delay on their own branch. The owner can read a delay on every branch and can clear one only on main.
- A call with no team role, including the existing scripts, may omit the branch. Those rows stay unscoped.
- Listing is `GET /warehouse?branchId=` and `GET /fleet/delays?branchId=`. `GET /fleet/delays?vehicleId=` still lists that van.

**Verified**

- `mvn -pl warehouse-service,fleet-service,api-gateway -am -DskipTests compile` succeeded. `bash -n` passed on `test-branch-work.sh`. The containers are not rebuilt yet.

### 2026-12-12 08:38 (UTC+8) — parcels, routes, and couriers carry a branch

**Status:** The code is in the tree. Rebuild user-service, the gateway, shipment-service, routing-service, and fleet-service before the suite checks it.

**What it does**

- A shipment, a route, and a courier store the delivering branch. The access token carries `branchId` and the team role. The gateway copies those onto `X-Deego-Branch-Id` and `X-Deego-Team-Role` and drops any values the caller sent.
- The owner can read every branch in the organization. A write is accepted only on the caller's own branch, which for the owner is main. A manager or staff member reads and writes only their branch. A courier does not open parcels, routes, or courier rows.
- A call that does not carry a team role, including the existing scripts and service-to-service calls, may omit the branch. Those rows stay unscoped. A delay proposal with no branch copies the branch from the first parcel that has one.
- Listing is `GET /shipments?branchId=`, `GET /routes?branchId=`, and `GET /fleet/couriers?branchId=`. Through the gateway, staff may post routes. Warehouse work and delays are not branch-scoped yet.

**Verified**

- `mvn -pl user-service,api-gateway,shipment-service,routing-service,fleet-service -am -DskipTests compile` succeeded. `bash -n` passed on `test-branch-scope.sh`. The containers are not rebuilt yet.

### 2026-12-12 08:26 (UTC+8) — account reads follow the branch

**Status:** The code is in the tree. Rebuild user-service before the suite checks accounts.

**What it does**

- `GET /auth/organizations/{id}/branches` now requires a login. The owner sees every branch. A manager sees their own branch. Staff, couriers, and another organization are refused.
- `GET /auth/branches/{id}/accounts` lists the seated people on that branch. The owner can read every branch in the organization. A manager can read only their own. Pending invites stay on the invite list.
- `POST /auth/accounts/{userId}/deactivate` turns off a staff or courier account, on any branch for the owner and on their own branch for a manager. The account stays on the team, the login stops, and the access token is revoked. The owner stays active. A manager stays active until a replacement is chosen. An open shift is left as it is.
- This does not yet limit parcel, route, warehouse, or delay writes to the main branch.

**Verified**

- `mvn -pl user-service -am -DskipTests compile` succeeded. `bash -n` passed on `test-auth.sh`, `test-invite.sh`, and `test-accounts.sh`. The container is not rebuilt yet.

### 2026-12-12 08:16 (UTC+8) — public register asks for a verified email

**Status:** The code is in the tree. Rebuild user-service before the suite checks verification.

**What it does**

- Register stores the account with `emailVerified` false and mails a code that lasts 24 hours. The code is not in the response. `POST /auth/verify` accepts it and marks the email verified. A bad code is 400. `POST /auth/verify/resend` always returns 200.
- Login still works before the email is verified, because the code is only in the mail. Invite claim still counts as verified.
- When `TURNSTILE_SECRET` is set, register requires a Turnstile token and checks it with Cloudflare. A missing or rejected token is 400. If Cloudflare cannot be reached, register is 503. An empty secret skips the check so the local suite can still register.

**Verified**

- `mvn -pl user-service -am -DskipTests compile` succeeded. `bash -n` passed on `test-verify.sh`. The container is not rebuilt yet.

### 2026-12-12 08:04 (UTC+8) — invites claim an account on a branch

**Status:** The code is in the tree. Rebuild user-service before the suite checks an invite.

**What it does**

- The owner invites `STAFF` or `COURIER` onto a branch, and invites the one `MANAGER` when opening any branch other than main. A manager can invite staff and couriers onto their own branch only. The main branch rejects a manager invite.
- The invite stores the name, email, branch, and role. The claim code is mailed and is not in the response. It lasts 7 days. `POST /auth/invites/claim` sets the password, marks the email verified, joins the team, and signs them in. A courier claim also asks fleet to open their courier row.
- A bad or unknown code is 400. An email that already has an account is 409. Someone outside the organization is 403.

**Verified**

- `mvn -pl user-service -am -DskipTests compile` succeeded. `bash -n` passed on `test-invite.sh`. The container is not rebuilt yet.

### 2026-12-10 09:26 (UTC+8) — an organization opens on a main branch

**Status:** The code is in the tree. Rebuild user-service before the suite checks the main branch.

**What it does**

- Registering an organization also creates one main branch named Main, one team on that branch, and puts the registering user on the team as `OWNER`.
- Login and refresh return `branchId` and `teamId`. `GET /auth/organizations/{id}/branches` lists that branch and its team.
- This does not change who may register, and it does not scope parcels yet. Invites, Turnstile, and branch rules are the next slices. The screen notes are in `DEE-Go-Frontend-Vision.md`.

**Verified**

- `mvn -pl user-service -am -DskipTests compile` succeeded. `bash -n` passed on `test-auth.sh`. The container is not rebuilt yet.

### 2026-12-10 08:44 (UTC+8) — a delay ends on the van and the parcels

**Status:** Live. The user ran the suite and it passed.

**What it does**

- `POST /plans/{id}/reject` requires `anotherSuggestion`. Yes stores a new pending plan with up to three other stop orders of the same parcels. No leaves the plan rejected so the manager can post a manual order. One parcel, or a parcel set with no unused order, stays pending and returns 409.
- `POST /plans` with `manual: true` stores the manager's own order. It is 409 while a suggestion set is still pending, and 409 after the incident is cleared. `POST /plans/{id}/revise` replaces a pending order and keeps the plan pending.
- Approving a set of suggestions names `suggestionIndex`. Applying that plan still replaces the route and stores one `DELAY_APPROVED` message, and now records a `DELAYED` scan for each open parcel on the route.
- `POST /fleet/delays/{id}/clear` still restores the van, then closes the incident. Parcels this incident set to `DELAYED` go back to `OUT_FOR_DELIVERY` with one `DELAY_CLEARED` message. A later plan for that incident is 409. Clearing again does not add a second scan or a second message.
- Through the gateway, revise and finish are manager-only, with approve, reject, and apply.

**Verified**

- `mvn -pl fleet-service,routing-service,ai-agent-service,api-gateway -am -DskipTests compile` succeeded. The user rebuilt those services and `test-delay-outcome.sh` passed with the rest of the suite.

### 2026-12-10 08:22 (UTC+8) — password reset and customer email use Amazon SES

**Status:** Live. The user ran the suite and it passed.

**What it does**

- `POST /auth/forgot` always returns 200. A known, enabled account gets a reset code stored as a hash for 15 minutes. Older unused codes for that user are closed. SES is asked to mail the code. The code is not in the response. A failed send is logged and the request still returns 200.
- `POST /auth/reset` sets the new password, marks the code used, and revokes that user's refresh tokens and access sessions. An unknown, expired, or used code is 400. A password shorter than 6 characters is 400.
- `POST /notifications` with channel `EMAIL` sends through SES. The row is `SENT` only after SES accepts it. Otherwise it is `FAILED`. `WS`, `SMS`, and `WEBHOOK` are unchanged.
- Mail uses `DEEGO_MAIL_FROM`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY`. Those can stay empty until the SES account is ready. The services still start.

**Verified**

- `mvn -pl user-service,notification-service -am -DskipTests compile` succeeded. The user rebuilt user-service and notification-service and `test-auth.sh` and `test-notification.sh` passed.

**Scripts**

- `test-auth.sh` accepts a known and an unknown forgot request, and rejects a bad reset code.
- `test-notification.sh` stores a customer email as `SENT` or `FAILED`.

### 2026-12-10 08:10 (UTC+8) — logout revokes the access token

**Status:** The code is in the tree. Rebuild `user-service` and `api-gateway` before the suite logs out.

**What it does**

- A new access token carries an id. That id is stored until the token would have expired.
- `POST /auth/logout` still takes the refresh token, and it requires `Authorization: Bearer` with the matching access token. Both are revoked.
- The gateway asks user-service whether the id is still live. A revoked or unknown id is 401. If user-service does not answer, the gateway returns 503.
- A token with no id, issued before this change, stays valid until it expires.
- Calls straight to ports 8081–8090 do not check the denylist.

**Verified**

- `mvn -pl user-service,api-gateway -am -DskipTests compile` succeeded.

**Scripts**

- `test-auth.sh` logs out with both tokens.
- `test-gateway.sh` uses the logged-out access token on a shipment read and expects 401.

### 2026-12-10 08:00 (UTC+8) — manager-only writes on the gateway

**Status:** The code is in the tree. Rebuild `api-gateway` before the suite checks these posts.

**What it does**

- A customer or a courier who posts to warehouse, routes, webhooks, notifications, simulations, or analytics days gets 403. A manager is allowed through.
- Reads on those paths stay open to any logged-in user.
- Gateway paths now match the controllers: `/api/routes`, `/api/simulations`, and `/api/webhooks`. `/api/ai/plans/...` drops the extra `/ai` segment so plan approval reaches ai-agent.
- Scans, chat, fleet delays, and courier location are unchanged.

**Verified**

- `mvn -pl api-gateway -am -DskipTests compile` succeeded.

**Scripts**

- `test-gateway.sh` expects 403 from a customer and a courier, and 400 from a manager, for one incomplete post in each of the six areas. A customer live simulation is 403 and is not started.

### 2026-12-09 11:19 (UTC+8) — the gateway checks role and organization

**Status:** The code is in the tree. Rebuild `api-gateway` and `shipment-service` before the suite checks a forbidden call.

**What it does**

- After a valid token, the gateway sets `X-Deego-Role` and `X-Deego-Organization-Id` from the token. Caller-supplied copies of those headers are dropped.
- `POST /api/fleet/shifts` allows `COURIER` and `MANAGER`. A customer is 403.
- `POST /api/ai/plans/{id}/approve`, `/reject`, and `/apply` allow `MANAGER` only.
- Cancel and status changes compare the organization header with the shipment. A different organization is 403. A direct call to port 8082 has no header and is unchanged.
- Booking through the gateway stores the token's organization and ignores a different id in the body.

**Verified**

- `mvn -pl api-gateway,shipment-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-gateway.sh` expects 403 for a customer shift, a customer or courier plan approval, and a customer cancel of another organization's parcel. A manager reaches fleet and plan approval, and can cancel their own parcel.

### 2026-12-09 11:05 (UTC+8) — the gateway requires an access token

**Status:** The code is in the tree. Rebuild `api-gateway` before the suite calls port 8080.

**What it does**

- `/api/auth/**` and gateway health stay open. A browser preflight (`OPTIONS`) stays open.
- Every other `/api/...` call needs `Authorization: Bearer` and a signature the user-service secret can verify. Missing, bad, and expired tokens are 401.
- A valid token is forwarded. The gateway does not read the role or the organization.
- Compose starts the gateway with the `nonacos` profile and the container addresses, so `lb://` resolves while Nacos is off.
- Calls straight to ports 8081–8090 are unchanged.

**Verified**

- `mvn -pl api-gateway -am -DskipTests compile` succeeded.

**Scripts**

- `test-gateway.sh` registers through the gateway, then expects 401 without a token, 401 with a bad token, and 404 from shipment with the login token.
- `test-health.sh` and `test-all.sh` include the gateway.

### 2026-12-09 10:52 (UTC+8) — `user-service` refresh and logout

**Status:** The code is in the tree. Rebuild `user-service` before the suite refreshes a session.

**What it does**

- Register and login return `accessToken` and `refreshToken`. The database stores the SHA-256 hash of the refresh token. It lasts 14 days.
- `POST /auth/refresh` returns a new pair and revokes the token that was sent. An unknown, expired, or revoked token is 401.
- `POST /auth/logout` revokes that refresh token and returns 204. Using it again, to refresh or to log out, is 401.
- The access token is still valid until its 120 minutes run out. No other service checks it yet.

**Verified**

- `mvn -pl user-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-auth.sh` refreshes once, rejects the old token, then rejects refresh and logout after logout.

### 2026-12-09 10:30 (UTC+8) — a closed shipment stays closed

**Status:** The code is in the tree. Rebuild `shipment-service` and `tracking-service` before the suite checks a cancel.

**What it does**

- `DELIVERED`, `FAILED`, and `CANCELLED` are closed. A different status is 409. The same closed status returns the row and does not write it again.
- `POST /shipments/{trackingNo}/cancel` sets `CANCELLED`. Cancelling again returns that row. Cancelling a delivered or failed parcel is 409.
- A scan after any of those three is 409, and the event is not stored. A tracking number with no shipment row, such as the scripted demo, is still recorded.
- An unknown status string is 400. Open parcels can still move to any known status, including `AT_WAREHOUSE` straight to `OUT_FOR_DELIVERY`, which the demo seed does.

**Verified**

- `mvn -pl shipment-service,tracking-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-shipment-tracking.sh` rejects a scan and a status change after delivery, cancels a second parcel, and leaves a failed parcel failed.

### 2026-12-08 20:24 (UTC+8) — `notification-service` retries a failed webhook

**Status:** Passed 2026-12-09. `test-webhook.sh` succeeded after the notification rebuild.

**What it does**

- A partner that cannot be reached, or that returns 500 or higher, stays `FAILED` and gets `next_retry_at` one minute ahead. A 4xx stays `FAILED` with no retry time.
- `POST /webhooks/deliveries/{id}/retry` sends that delivery again and adds 1 to `attempt`. After 3 attempts the retry time is cleared.
- A `SENT` delivery returns the same row and does not call the partner again. A delivery with no retry time is 409.

**Verified**

- `mvn -pl notification-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-webhook.sh` retries an unreachable partner through the third attempt, refuses a 405, and leaves a sent delivery alone.

### 2026-12-08 20:04 (UTC+8) — `notification-service` delivers a webhook

**Status:** The code is in the tree. Rebuild `notification-service` before the suite queues a webhook event.

**What it does**

- `POST /webhooks/{id}/events` POSTs the payload to the partner URL. The body is signed with the endpoint secret in `X-Deego-Signature` (HMAC-SHA256). `X-Deego-Event` names the event.
- A 2xx reply is stored as `SENT` with the HTTP status and attempt 1. An HTTP error is `FAILED` with that status. A partner that cannot be reached is `FAILED` with no HTTP status.
- Registering an endpoint is unchanged. The secret is still not returned.

**Verified**

- `mvn -pl notification-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-webhook.sh` records a failed call to an example partner, then delivers `SCAN_SORTED` to this service's own notification inbox and expects `SENT`.

### 2026-12-08 19:50 (UTC+8) — `notification-service` partner webhook

**Status:** The code is in the tree. Rebuild `notification-service` before the suite registers a webhook.

**What it does**

- `POST /webhooks` stores an organization's URL, secret, and event list. The same organization and URL returns the existing row. The secret is not sent back.
- `GET /webhooks?organizationId=` lists that organization's endpoints. An organization with none returns an empty list.
- `POST /webhooks/{id}/events` queues one delivery as `PENDING`. An event outside the list is 400. The partner URL is not called yet.

**Verified**

- `mvn -pl notification-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-webhook.sh` registers an endpoint, reads it back, and queues `SCAN_ARRIVED`.
- `seed-check.sh` registers `https://partner.example/deego` for the demo organization.
- `test-all.sh` runs the webhook check after the notification check.

### 2026-12-08 16:18 (UTC+8) — `ai-agent-service` chat reads today's late count

**Status:** The code is in the tree. Rebuild `ai-agent-service` before the suite asks how many deliveries are late.

**What it does**

- `ANSWER` treats the words "late today" as the action `LATE_TODAY` and reads `GET /analytics/days/{today}`.
- The reply is `3 deliveries are late today.`, `1 delivery is late today.`, or `No deliveries are late today.` A day with no row says `No report is stored for today.` If analytics does not answer, the chat is still stored.
- A tracking number is still a parcel lookup. `GUIDE` and `PREPARE` stay fixed sentences.
- `understand()` remains the place a later model call will choose one of these actions.

**Verified**

- `mvn -pl ai-agent-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-chat.sh` stores the same late count for today and yesterday, then checks the reply and a guide.
- `seed-check.sh` stores today and yesterday as 0 late, then expects `No deliveries are late today.`

### 2026-12-08 16:04 (UTC+8) — `ai-agent-service` chat looks up a parcel

**Status:** The code is in the tree. Rebuild `ai-agent-service` before the suite asks where a parcel is.

**What it does**

- `POST /chats`, `POST /chats/{id}/messages`, and `GET /chats/{id}` store a question and a reply. Modes are `ANSWER`, `GUIDE`, and `PREPARE`.
- `ANSWER` reads a tracking number such as `DG20261208-1234`, calls shipment-service, and replies `Parcel … is CREATED.` A missing parcel is reported in the reply. The chat is still stored if shipment-service does not answer.
- A question with no tracking number keeps the fixed sentence. `GUIDE` and `PREPARE` stay fixed sentences.
- `understand()` is the place a later model call will turn any wording into an action the services already expose. Today the only action is the parcel status.

**Verified**

- `mvn -pl ai-agent-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-chat.sh` books a parcel and checks the status, a missing number, and a guide that keeps its fixed reply.
- `seed-check.sh` asks where the candles parcel is and expects `SORTED`.

### 2026-12-08 15:35 (UTC+8) — `ai-agent-service` apply an approved plan

**Status:** The paste is in the tree. Rebuild `ai-agent-service` before the suite calls `POST /plans/{id}/apply`.

**What it does**

- `POST /plans/{id}/apply` takes an approved plan, a courier, and a service date. Routing replaces that courier's planned route and stores the new route id on the plan.
- A pending or rejected plan is 409. Applying the same plan again returns the same route and keeps the one delay message.
- Approving still only records the decision.

**Verified**

- `mvn -pl ai-agent-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-plan-apply.sh` approves a plan, applies it, and reads the old route, the new route, and the delay message.
- `test-all.sh` runs it after the proposal check.
- The demo seed still leaves its plan and proposal pending.

### 2026-12-08 15:16 (UTC+8) — `simulation-service` live demo

**Status:** The paste is in the tree. Rebuild `simulation-service` before the suite calls `POST /simulations/live`.

**What it does**

- `POST /simulations/live` registers a shipper and a courier, books one parcel, arrives and sorts it, plans a route, reports a breakdown, and leaves a pending plan. The six beats store the real ids.
- The shipment ends as `SORTED`. `POST /simulations` still plays the script only.
- A failed call is stored as a `FAILED` run instead of throwing the error away.

**Scripts**

- `test-simulation-live.sh` plays the live run, then reads the shipment and the plan.
- `test-all.sh` runs it after the script-only simulation check.
- The demo seed still plays `demo-1` and does not book a live parcel.

### 2026-12-08 14:54 (UTC+8) — `simulation-service` demo script

**Status:** The paste is in the tree. Rebuild `simulation-service` before the suite calls `POST /simulations`.

**What it does**

- `POST /simulations` plays `demo-1` and stores six beats: `BOOKED`, `ARRIVED`, `SORTED`, `ROUTED`, `BREAKDOWN`, `PLAN_READY`. The run finishes as `COMPLETED`.
- An unknown script name is 400. Clicking again starts a new run.
- The tracking number `DG-SIM-1001` is part of the script. It is not a shipment row.

**Verified**

- `mvn -pl simulation-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-simulation.sh` plays the script and reads it back.
- `seed-check.sh` plays `demo-1` once per seed run.
- Health and `test-all.sh` include simulation on 8090.

### 2026-12-08 14:34 (UTC+8) — `analytics-service` daily report

**Status:** The paste is in the tree. Rebuild `analytics-service` before the suite calls `POST /analytics/days`.

**What it does**

- `POST /analytics/days` stores one day's delivery, fleet, and warehouse counts. The same day replaces those three rows.
- `GET /analytics/days/{day}` reads them back. A day with no report is 404. A negative count is 400.
- This service does not read the other databases. The caller sends the numbers.

**Verified**

- `mvn -pl analytics-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-analytics.sh` records a day, then replaces it.
- `seed-check.sh` writes today as 1 delivered parcel, 1 open incident, and 3 warehouse arrivals.
- Health and `test-all.sh` include analytics on 8089.

### 2026-12-08 11:07 (UTC+8) — `routing-service` proposed route

**Status:** The paste is in the tree. Rebuild `routing-service` before the suite calls `POST /routes/proposals`.

**What it does**

- `POST /routes/proposals` stores a pending new stop order for a delay plan. The same plan returns the row that is already stored.
- `POST /routes/proposals/{id}/apply` marks the courier's planned route `SUPERSEDED`, marks its pending stops `REASSIGNED`, and opens a new `PLANNED` route in the proposed order.
- Each parcel gets one `WS` message, template `DELAY_APPROVED`. Applying again returns the same route and does not send a second message.
- If notification is down, the route change still stands.

**Verified**

- `mvn -pl routing-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-proposal.sh` reorders two stops, applies the proposal, and checks the old route, the new route, and the message.
- `seed-check.sh` stores a pending proposal for courier 7 and does not apply it.

### 2026-12-08 10:55 (UTC+8) — `ai-agent-service` delay plan

**Status:** The paste is in the tree. Rebuild `ai-agent-service` before the suite calls port 8088 for `/plans`.

**What it does**

- `POST /plans` stores a `PENDING` plan for an incident. Parcels are ranked in the order they were sent. Each one gets a draft `WS` message on the plan.
- An empty list or a repeated tracking number is 400. Drafting again while a plan is still `PENDING` returns that same plan.
- `POST /plans/{id}/approve` and `POST /plans/{id}/reject` record the decision. Deciding the other way after that is 409.
- `proposedRouteId` stays empty. Approving a plan does not move stops and does not send the draft.

**Verified**

- `mvn -pl ai-agent-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-plan.sh` drafts a plan from a breakdown, approves it, and rejects a second plan.
- `seed-check.sh` leaves a pending plan on the demo breakdown.
- Health and `test-all.sh` include ai-agent on 8088.

### 2026-12-08 10:40 (UTC+8) — `fleet-service` breakdown report

**Status:** The paste is in the tree. The image that is running was rebuilt after this paste.

**What it does**

- `POST /fleet/delays` records a `BREAKDOWN`, `TRAFFIC`, or `OTHER` on the courier's open shift. A report before a shift is 400.
- `BREAKDOWN` sets the vehicle to `BROKEN`. Traffic and other reasons leave it `IN_USE`.
- Reporting again while one incident is still open returns that same row, so the demo seed can run more than once.
- `POST /fleet/delays/{id}/clear` sets `clearedAt`. Clearing a breakdown puts the van back to `IN_USE` while the shift is still active.
- `GET /fleet/delays/{id}` and `GET /fleet/delays?vehicleId=`.
- This request stores the incident. It does not message the customer.

**Verified**

- `mvn -pl fleet-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-delay.sh` covers the bad reason, the open incident, clear, and a later traffic report.
- `seed-check.sh` leaves a flat-tire breakdown open on `DEE-100`.

### 2026-12-08 09:51 (UTC+8) — `fleet-service` courier, vehicle, shift, live position

**Status:** The paste is in the tree. Live suite still has not been run since warehouse, notification, routing, and fleet were added.

**What it does**

- `POST /fleet/couriers` and `POST /fleet/vehicles` create the row. The same user or the same plate returns the existing row, so the demo seed can run again.
- `POST /fleet/shifts` opens an `ACTIVE` shift and marks the vehicle `IN_USE`. A second shift on a different vehicle is 409. The same courier and vehicle returns the shift that is already open.
- `POST /fleet/couriers/{id}/location` writes Redis key `fleet:courier:{id}:location`. A position before a shift is 400.
- `GET /fleet/couriers/{id}/location` reads that key back.
- Redis is published on `127.0.0.1:6379` so a host `mvn spring-boot:run` can reach it. Compose still sets `SPRING_DATA_REDIS_HOST=redis`.

**Verified**

- `mvn -pl fleet-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-fleet.sh` covers the repeat courier, the position, and the second-shift rejection.
- `seed-check.sh` puts courier `C-DEMO` in vehicle `DEE-100` and stores a position.
- Health and `test-all.sh` include fleet on 8085.

### 2026-12-08 09:21 (UTC+8) — `routing-service` stop list and map payload

**Status:** The paste is in the tree. Live suite still has not been run since warehouse, notification, and routing were added.

**What it does**

- `POST /routes` saves a `PLANNED` route for a courier and a date. Stops are numbered from 1. The first ETA is 09:00, then every next stop is 30 minutes later.
- An empty stop list is 400. The same tracking number twice is 400.
- `GET /routes/{id}/map` returns a polyline and one point per stop. The line starts at the warehouse (`121.4737, 31.2304`) and steps east and north. That is a stand-in until a maps API supplies the road shape.
- `proposed_route` is still unused. That table is for a manager-approved reroute.

**Verified**

- `mvn -pl routing-service -am -DskipTests compile` succeeded.

**Scripts**

- `test-routing.sh` sorts one parcel, plans a route, and checks the map payload.
- `seed-check.sh` plans courier 7 across the three demo parcels.
- Health and `test-all.sh` include routing on 8086.

### 2026-12-08 09:00 (UTC+8) — `notification-service` message per scan

**Status:** Code is in and compiles. The live suite has not been run again since warehouse and notification were added. `./run-all.sh` rebuilds the images and then runs the checks.

**What it does**

- After tracking stores a scan, it calls `POST /notifications`.
- The row is channel `WS`, target is the tracking number, template is `SCAN_` plus the event type (`SCAN_ARRIVED`).
- Status is `SENT` immediately. There is no SMS or email provider yet. The row is the in-app message.
- `GET /notifications?target={trackingNo}` lists that parcel's messages.
- A channel other than `SMS`, `EMAIL`, `WS`, or `WEBHOOK` is 400.
- If notification is down, the scan is still saved.
- Compose sets `NOTIFICATION_SERVICE_URL` to `http://notification-service:8087`.

**Scripts**

- `test-notification.sh` rejects a bad channel, records `ARRIVED`, and expects one `SENT` `WS` `SCAN_ARRIVED` message.
- `test-health.sh` and `test-all.sh` include notification on 8087.
- `seed-check.sh` checks that the candles parcel has `SCAN_BOOKED`, `SCAN_ARRIVED`, and `SCAN_SORTED`.

**Verified**

- `mvn -pl tracking-service,notification-service -am -DskipTests compile` succeeded.

### 2026-12-08 08:46 (UTC+8) — `warehouse-service` arrive and sort

**Status:** Code is in and compiles. The live suite has not been run again since these endpoints were added. `./run-all.sh` rebuilds the image and then runs the checks.

**What it does**

- `POST /warehouse` creates the building. The same `code` returns the existing row, so the scripts can seed `WH-1` every run. There is no Flyway seed.
- `POST /warehouse/arrivals` writes a `dock_scan` and asks tracking to record `ARRIVED`. The shipment becomes `AT_WAREHOUSE`.
- `POST /warehouse/sorts` writes a `sort_assignment` and asks tracking to record `SORTED`. The shipment becomes `SORTED`. Sorting before arrival is 400. Sorting the same parcel twice is 409.
- `GET /warehouse/parcels/{trackingNo}` and `GET /warehouse/backlog`.
- Package stays `com.deego.warehouse_service`, which is what the existing main class scans.
- Tracking is called at `TRACKING_SERVICE_URL` (Compose: `http://tracking-service:8083`). Discovery is still off.

**Scripts**

- `test-warehouse.sh` creates a warehouse, then checks arrive, backlog, sort, and the second-sort rejection.
- `test-health.sh` and `test-all.sh` include warehouse on 8084.
- `seed-check.sh` opens `WH-1`. Candles are arrived and sorted through the warehouse. Books and tea are arrived there, then the courier scans stay on tracking.
- `./run-all.sh` builds, starts the stack without waiting on Nacos, and runs `test-all.sh`.
- `*.sh` under `DEE-Go/scripts/` is gitignored. `run-all.sh` is tracked.

**Verified**

- `mvn -pl warehouse-service -am -DskipTests compile` succeeded (19 source files).

### 2026-12-07 22:50 (UTC+8) — Service startup incident closed

**Status:** Resolved. `./scripts/test-all.sh` printed `ALL CHECKS PASSED`.

**Cause**

- With discovery on, a Nacos client still in `STARTING` threw `NacosException: Client not connected, current status:STARTING`. `fail-fast` defaults to true, so the JVM exited. Docker kept the published port, and curl reported `(52) Empty reply from server`. Those containers then restarted in a loop.
- Compose still waited for Nacos to be healthy, so a recreate could leave the apps in `Created` even with `NACOS_ENABLED=false`. Some already-running containers were still on `NACOS_ENABLED=true` from before that flag was set.
- Docker Desktop's VM is about 3.8GB. Nacos at `-Xmx768m` plus eleven app JVMs made Nacos's embedded Derby hit `Login timeout exceeded` while loading `derby-schema.sql`. Port 8848 never opened. An older extra `deego-nacos` container was also using CPU.
- MySQL `max_connections` is 151. Eleven services at Hikari's default of 10 connections reached about 101 connected.
- After discovery was off, tracking's Feign call still failed: the JDK HTTP client cannot send `PATCH` (`Invalid HTTP method: PATCH`), so a scan did not update shipment status.

**What changed**

- Every service and the gateway set `spring.cloud.nacos.discovery.fail-fast=false`. Compose also sets `SPRING_CLOUD_NACOS_DISCOVERY_FAIL_FAST=false` so the current images pick it up without a rebuild.
- Apps depend only on MySQL (fleet also on Redis). Nacos is a Compose profile, not started by a normal `docker compose up`. Heap is `128m/384m/128m`. Start it later with `docker compose --profile nacos up -d nacos`.
- Hikari pool size is 3, minimum idle 1.
- Tracking calls shipment at `http://shipment-service:8082` while Nacos has no instance (`SHIPMENT_SERVICE_URL`). `feign-hc5` is on the classpath and `spring.cloud.openfeign.httpclient.hc5.enabled=true`, so `PATCH /shipments/{trackingNo}/status` works.
- `test-health.sh` retries for up to three minutes instead of failing on the first empty reply. `*.sh` is gitignored, so that script change is local only.

**Verified**

- A throwaway warehouse container pointed at a dead Nacos address logged `Failfast is false`, reached `Started`, and returned HTTP. The same image with the default fail-fast kept exiting.
- After recreate, user, shipment, and tracking stayed at 0 restarts and health `UP` on 8081, 8082, and 8083.
- Full suite: register, login, wrong password 401, create `CREATED`, missing shipment 404, bad event 400, then `ARRIVED` → `AT_WAREHOUSE`, `SORTED` → `SORTED`, `OUT_FOR_DELIVERY` → `OUT_FOR_DELIVERY`, `DELIVERED` → `DELIVERED`, history length 4. Seed parcels: candles `SORTED`, books `OUT_FOR_DELIVERY`, tea `DELIVERED`.

### 2026-12-05 16:14 (UTC+8) — `tracking-service` record event + history

**Status:** Phase 2 scan spine (tracking half) works. Nacos on.

**Verified**

- Health **UP** on `:8083`
- `POST /tracking/events` → `200` with event `id`, `ARRIVED`, etc.
- `GET /tracking/{trackingNo}` → JSON array of events
- Flyway: `tracking_db.tracking_event` present
- Package layout: `com.deego.tracking.*` (had to fix folders + kill stale process on 8083)

**Not done yet**

- Feign call to `shipment-service` to refresh `shipment.status` when an event is recorded
- RocketMQ `parcel.status_changed` / notification fan-out

### 2026-12-05 15:18 (UTC+8) — `shipment-service` create + get by tracking number

**Status:** Phase 1 booking spine works. Nacos left **enabled** (starts cleanly).

**Verified**

- `shipment-service` on port **8082**, health **UP**
- `POST /shipments` creates a row, assigns `trackingNo` (e.g. `DG20261205-4821`), status `CREATED`, `labelUrl`
- `GET /shipments/{trackingNo}` returns the shipment (404 only if the id is wrong / placeholder)

**What’s in `shipment-service` now**

| Area | Done |
|---|---|
| Package | `com.deego.shipment` |
| Create / get / label stub | `ShipmentController` → `ShipmentService` |
| Persistence | MyBatis-Plus + `shipment` table (Flyway `V1__init.sql`) |
| Tracking number | `DG` + `yyyyMMdd` + `-` + 4 digits |
| Auth on this service | Not yet — `organizationId` passed in the body for now |

**Next:** `tracking-service` — append-only scan events, then optionally Feign back to update shipment status.

### 2026-12-05 14:40 (UTC+8) — Stack aligned on Spring Boot 3.2 so Nacos can work

**Status:** All 11 services moved from Boot 4.2 to a matching Spring Cloud Alibaba stack. Needs a build + run check on the Mac.

**Versions (pinned once in `DEE-Go/pom.xml`)**

| | Version |
|---|---|
| Spring Boot | 3.2.12 |
| Spring Cloud | 2023.0.3 |
| Spring Cloud Alibaba | 2023.0.1.2 (Nacos client 2.3.x) |
| MyBatis-Plus | 3.5.9 (`mybatis-plus-spring-boot3-starter`) |
| jjwt | 0.12.6 |

**Changed**

- `DEE-Go/pom.xml` is now a real parent (`<packaging>pom</packaging>`, `<modules>`, shared `<dependencyManagement>`). Service POMs inherit from it and list dependencies without versions.
- Gateway: removed OAuth2 *Authorization Server* + WebMVC gateway; now reactive `spring-cloud-starter-gateway` + Nacos + LoadBalancer (+ jjwt for JWT checks later).
- Every business service: web, actuator, validation, Nacos discovery, LoadBalancer, OpenFeign, MySQL, Flyway, MyBatis-Plus. `fleet-service` also Redis.
- Fixed every `application.properties` (YAML had been pasted into them). Added env-var overrides (`PORT`, `DB_URL`, `DB_USER`, `DB_PASSWORD`, `NACOS_ADDR`, `NACOS_ENABLED`, `JWT_SECRET`) for hosting later, and `spring.flyway.baseline-on-migrate=true`.
- Gateway: new `/api/auth/**` → user-service route; CORS for `localhost` and `*.vercel.app`; `nonacos` profile (`application-nonacos.yml`) that routes to fixed URLs when Nacos isn't running.
- Packages for Person A services: `com.deego.shipment`, `com.deego.tracking`, `com.deego.notification`, `com.deego.gateway` (Person B services left as-is).
- `user-service`: removed the hand-built `SqlSessionFactory` (only needed on Boot 4); MyBatis-Plus autoconfigures again.

**Notes**

- `DEE-Go/src` (the original Initializr app) is no longer built, since the parent is `pom` packaging. Safe to delete later.
- Build without tests for now: `./mvnw -DskipTests package` (the `contextLoads` tests need MySQL + Nacos running).

### 2026-12-03 19:57 (UTC+8) — `user-service` auth works end-to-end

**Status:** Phase 1 (identity) is working on a local Homebrew MySQL.

**Verified**

- MySQL running via Homebrew (`brew services`); local login as `root` works  
- `user-service` starts on port **8081**  
- Actuator health returns **`UP`**  
- `POST /auth/register` creates user + organization and returns a JWT  
- Flyway SQL was applied (tables in `user_db`); Boot 4 was not auto-running bare Flyway until tables were created / starter adjusted  

**What’s in `user-service` now**

| Area | Done |
|---|---|
| Package layout | `com.deego.user` (controller, service, domain, dto, mapper, security, config) |
| Register / login | `AuthController` → `AuthService` |
| Password hashing | BCrypt |
| JWT | `JwtService` (jjwt 0.12.x) |
| Persistence | MyBatis-Plus mappers + manual `MybatisPlusConfig` (`SqlSessionFactory`) |
| Schema | `V1__init.sql` — `organization`, `app_user`, `organization_member`, `api_client`, `refresh_token` |
| Security | `/auth/**` and health permitted; CSRF/form/httpBasic off; stateless |
| Config | Single `application.properties` (port, datasource, Flyway, JWT) |

**Decisions / notes from this stretch**

- GroupId **`com.deego`**; services live under folder **`DEE-Go/`**  
- Initializr used **Spring Boot 4.2.0** — works for local auth, but **Spring Cloud Alibaba 2023.x does not match** Boot 4 / Cloud 2026. Nacos/load balancing deferred until stack alignment or a Boot 3.x line  
- Docker Hub pulls for Nacos failed earlier (network `EOF`) — skipped Docker for now; local MySQL is fine for development; production will only change JDBC host/credentials  
- POM lesson: JWT / MyBatis-Plus must sit under `<dependencies>`, not only `<dependencyManagement>`  
- Package lesson: folders `com/deego/user` must match `package com.deego.user...` (not `user_service`)  
- MyBatis-Plus Boot 3 starter does not auto-wire cleanly on Boot 4 → manual `MybatisPlusConfig`  
- Flyway: tables missing caused register `500` while health could still be `UP`; apply migrations / use `spring-boot-starter-flyway` going forward  

**How to smoke-test (current)**

```bash
curl -s http://localhost:8081/actuator/health

curl -i -X POST http://localhost:8081/auth/register \
  -H 'Content-Type: application/json' \
  -d '{
    "email":"shipper@example.com",
    "password":"secret12",
    "fullName":"Ada Shipper",
    "role":"CUSTOMER",
    "organizationName":"Ada Candles Co"
  }'

curl -s -X POST http://localhost:8081/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"shipper@example.com","password":"secret12"}'
```

**Not done yet in this milestone**

- JWT filter on protected routes  
- Partner API clients / plan enforcement at gateway  
- Nacos discovery + `lb://` gateway routing  
- `shipment-service` booking APIs  
- Other services beyond scaffolding  

---

### 2026-12-03 (earlier) — Scaffolding & platform prep

- Created / organized multi-service tree under `DEE-Go/` (gateway + business services)  
- Flyway `V1__init.sql` added per DB service (gateway has no DB)  
- Application config per service (ports 8080–8090 pattern)  
- Attempted Nacos + LoadBalancer wiring; blocked on Docker image pull / BOM mismatch with Boot 4  
- Wrote project brief + frontend vision markdown for sharing with partner  
- Frontend folder already present (`ME/frontend`) for later wiring  

---

### 2026-11 / planning (pre-code)

- Requirements: Smart Logistics & Last-Mile Fleet Tracker → product name **DEE-Go**  
- Spring Cloud microservices plan: gateway, user, shipment, tracking, warehouse, fleet, routing, notification, ai-agent, analytics, simulation  
- Extra features planned: map routes, one-button Run Simulation, AI delay assistant + approve, top AI chat bar, SaaS plans, partner API  
- Partner split sketched (platform/shipment spine vs ops/AI/demo)  

---

## Current snapshot (as of 2026-12-13 16:24 UTC+8)

| Item | State |
|---|---|
| Repo layout | `ME/` → `DEE-Go/` + `frontend/` |
| Runnable & tested live | Chat can stay on one parcel. Which courier has the most stops left is written and not rebuilt yet. Plan limits are not enforced. |
| Warehouse | Arrive and sort code compiles. |
| Notification | A stored scan writes an in-app `WS` message. A partner webhook is signed and POSTed. A reachable failure can be retried up to 3 times. |
| Routing | Stop list and map payload are in the tree. |
| Fleet | Courier, vehicle, shift, live GPS, and the breakdown report are in the tree. |
| AI plan | Approving a plan records the decision. Applying an approved plan replaces the courier's route. The paste is in the tree. |
| Chat | `ANSWER` returns a parcel's status, today's late count, and which courier has the most stops left. The same chat can say "it", then confirm a cancel or a release, then stop. An empty key keeps the wording match. `GUIDE` and `PREPARE` stay fixed replies. |
| Proposed route | Applying a proposal supersedes the live route and stores a delay message. The paste is in the tree. |
| Analytics | One set of daily counts is in the tree. Recording the same day replaces them. |
| Simulation | `POST /simulations` stores the demo beats. `POST /simulations/live` books a real parcel and leaves a pending plan. Both pastes are in the tree. |
| Local DB | Compose MySQL on `127.0.0.1:3307`. One schema per service. |
| Nacos | Up for the check on 2026-12-12. Profile `nacos`, MySQL database `nacos`, heap `128m` / `384m` / `128m`. A normal `docker compose up` does not start it. |
| Gateway `lb://` | The gateway asks the registry. Both shipment copies register as `shipment-service`. |
| Frontends wired to APIs | Not started |

### Suggested ports (local)

| Service | Port | DB |
|---|---|---|
| api-gateway | 8080 | — |
| user-service | 8081 | user_db |
| shipment-service | 8082 | shipment_db |
| tracking-service | 8083 | tracking_db |
| warehouse-service | 8084 | warehouse_db |
| fleet-service | 8085 | fleet_db |
| routing-service | 8086 | routing_db |
| notification-service | 8087 | notification_db |
| ai-agent-service | 8088 | ai_agent_db |
| analytics-service | 8089 | analytics_db |
| simulation-service | 8090 | simulation_db |

---

## Next up

The working list is **To-do** at the top of this file. Which courier has the most stops left is written. Next check is a rebuild of `routing-service` and `ai-agent-service`, then `test-chat.sh`, with `AI_API_KEY` left empty. Plan limits stay unenforced.

---

## How we update this file

When a milestone lands, add a new dated block under **Changelog** (newest first):

```markdown
### YYYY-MM-DD HH:MM (UTC+8) — short title

**Status:** …

**Verified**
- …

**Notes**
- …
```

Keep secrets out of this file (no DB passwords, no JWT secrets).
