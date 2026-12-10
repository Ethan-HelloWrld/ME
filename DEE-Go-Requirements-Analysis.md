# DEE-Go — Requirements Analysis

Working scaffold for the class build. It states what the product must do, who it is for, and which of those rules the backend already meets.

**Product:** DEE-Go  
**Date:** 2026-12-09  
**Reads with:** [DEE-Go-Project-Brief.md](./DEE-Go-Project-Brief.md), [DEE-Go-Frontend-Vision.md](./DEE-Go-Frontend-Vision.md), [DEE-Go-PROGRESS.md](./DEE-Go-PROGRESS.md)

This file is the requirements list. The brief is the architecture. The vision is how the screens should feel. The progress log is what is in the tree today.

---

## How to extend this scaffold

- Keep the IDs. Add `FR-59`, `UC-15`, `BR-12`, or `NFR-11`. Do not renumber a row that already exists.
- One sentence per requirement. Put the story in the use case and the hard rule in the business-rule table.
- Set **Priority** to Must, Should, or Could.
- Set **Source** to Brief, Vision, Progress review (2026-12-08), or Team when you decide something new.
- Set **Status** to Met, Partial, Open, or Dropped.
- When a row changes, add one line under **Decision log** at the bottom. Leave the old wording in that log so the ID still means something.

**Status words**

| Status | Meaning |
|---|---|
| Met | The behavior exists and a script has checked it. |
| Partial | Some of the behavior exists. The gap is named in the row. |
| Open | Required, and not built. |
| Dropped | The team removed it. Say why in the decision log. |

---

## 1. Problem and goals

A last-mile operator finds out late when a van breaks down or traffic stacks up. Customers are not warned, and reassignment happens by phone.

DEE-Go covers one parcel from booking through warehouse sort, a courier route, delivery or failure, and a delay that a manager approves before the live route changes.

**Goals**

- A customer can book, label, track, and reschedule.
- A courier can run a shift, follow stops, scan, and report a delay in one action.
- A manager can see fleet, warehouse, and the day's counts, and can approve or reject an AI plan.
- A larger shipper can connect their own system with a scoped API and a signed webhook.
- A class demo can play that story from one simulation action, then one approval.

**Demo boundary.** One city, one warehouse, a simulated fleet. Sample data is enough. The operator in the demo is DEE-Go.

---

## 2. Stakeholders

| Stakeholder | Interest | What "good" means for them |
|---|---|---|
| Customer / shipper | Their parcels only | Book, track, and hear about a delay without seeing the fleet. |
| Courier | Today's work | A short stop list, a scan, and a one-tap delay report. |
| Operations manager | The live network | Map, backlog, late counts, and a plan they can approve. |
| Partner system (Larger plan) | Their orders in their own software | Book, label, track, reschedule, and receive signed status posts. |
| Class audience | A visible story | One simulation, then one approval, on a map and a console. |
| Builders | A backend they can run | Each service owns its data. A script can replay the journey. |

---

## 3. Scope

**In v1**

- Register, login, organization, and a stored plan name (Small, Growing, Larger).
- Book, label, track, reschedule, and cancel.
- Warehouse arrive and sort.
- Routes, stops, ETAs, and a map payload.
- Courier, vehicle, shift, live position, and a delay report.
- AI delay plan with manager approve / reject, then apply onto a route.
- In-app messages, and signed partner webhooks.
- Daily counts and a chat bar.
- A simulation the presenter can run.

**Out of v1**

- Payments.
- International shipping.
- More than one warehouse.
- Connecting to outside carrier companies.
- An AI that changes a live route with no manager approval.
- A partner seeing raw fleet GPS or another shipper's parcels.

**Not decided yet.** Whether SMS is required, whether a failed delivery can be rescheduled, and whether RocketMQ is required for the graded build or direct HTTP is enough. Those sit in [Open questions](#13-open-questions).

---

## 4. Actors

| Actor | Kind | Allowed to |
|---|---|---|
| Customer | Human, role `CUSTOMER` | Register, book, label, track, reschedule, and cancel their own shipments. Read their own messages. |
| Courier | Human, role `COURIER` | Start a shift, post location, scan, mark delivered or failed, report a delay. |
| Operations manager | Human, role `MANAGER` | Fleet, warehouse, routes, day report, approve or reject a plan, apply an approved plan. |
| Partner system | Software on the Larger plan | `/partner/v1` for their organization, plus a signed webhook. |
| Delay agent | System | Draft a plan and draft messages. It does not apply a route. |
| Simulation | System | Drive the same APIs a person would, and store the run. |
| Maps provider | External, optional | Road distance and geometry. A stand-in line is allowed until this exists. |
| Mail provider | External, not chosen | Accept an email before a row is marked sent. |
| LLM | External, optional | Turn chat wording into an action the services already have. |

A person chooses a role at registration today. That is not the finished rule. See BR-02.

---

## 5. Functional requirements

### Identity and access

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-01 | A new user registers with email, password, and name, and receives a token. An organization name creates that organization on the Small plan and makes the user its owner. | Must | Brief | Met |
| FR-02 | Login with the right password returns a token carrying user, email, role, organization, and plan. A wrong password is rejected. | Must | Brief | Met |
| FR-03 | Passwords are stored hashed, never as the text the user typed. | Must | Brief | Met |
| FR-04 | A user can ask to reset a forgotten password, set a new one, and the previous token stops working. | Must | Progress review | Open |
| FR-05 | Login, refresh, and logout are one session. A logged-out token is rejected. The existing `refresh_token` table is the store for that. | Must | Progress review | Open |
| FR-06 | The gateway checks the token on every call that is not public. | Must | Brief | Open |
| FR-07 | A write checks the role and the organization on the token. A customer cannot approve a plan, open a shift, or change another organization's parcel. | Must | Progress review | Open |
| FR-08 | Plan names Small, Growing, and Larger are enforced, not only stored. | Should | Brief | Partial — the name is stored on the organization. Nothing refuses a call the plan does not include. |

### Shipment

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-09 | Booking requires an organization, sender, and recipient, and assigns a tracking number `DG` + date + 4 digits. The first status is `CREATED`. | Must | Brief | Met |
| FR-10 | A shipment can be read by its tracking number. An unknown number is a not-found error. | Must | Brief | Met |
| FR-11 | The customer can print a label for that tracking number. | Must | Brief | Partial — the API returns a stub path, not label bytes. |
| FR-12 | Status follows `CREATED`, `AT_WAREHOUSE`, `SORTED`, `OUT_FOR_DELIVERY`, then `DELIVERED` or `FAILED`. `DELAYED` and `RESCHEDULED` are side states. | Must | Brief | Partial — a scan can set these. Any later patch can overwrite them. |
| FR-13 | The customer can reschedule a shipment that is still open. | Should | Brief, Vision | Open — `RESCHEDULED` exists as a status. There is no reschedule request. |
| FR-14 | Cancel closes the shipment. After that, no scan and no status patch can change the row. | Must | Progress review | Open — there is no cancel status. |
| FR-15 | `DELIVERED` is terminal. A later scan or status patch is rejected. | Must | Progress review | Open |
| FR-16 | A customer list shows only that organization's shipments. | Must | Vision | Open — create and get exist. A list filtered by the token's organization does not. |

### Tracking, warehouse, route, fleet

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-17 | A scan is append-only history. Unknown event types are rejected. | Must | Brief | Met |
| FR-18 | A stored scan updates the shipment status and writes one in-app message. If notification is down, the scan still stands. | Must | Brief | Met |
| FR-19 | A scan after a closed shipment is rejected. | Must | Progress review | Open |
| FR-20 | A warehouse is created by code. The same code returns the existing building. | Must | Brief | Met |
| FR-21 | Arrive records a dock scan. Sort records a route assignment. Sort before arrive is rejected. Sorting the same parcel twice is rejected. | Must | Brief | Met |
| FR-22 | Backlog for a warehouse can be read. | Must | Vision | Met |
| FR-23 | A route is a dated stop list for one courier. Stops have an order and an ETA. An empty list or a repeated tracking number is rejected. | Must | Brief | Met — ETAs step by 30 minutes from 09:00. They do not come from a maps API. |
| FR-24 | A map payload returns the route status, a polyline, and one point per stop. | Must | Vision | Partial — the line is a computed stand-in from a fixed warehouse point. |
| FR-25 | A delay proposal can replace a courier's planned route. The old route is superseded once. Applying again does not send a second delay message. | Must | Brief | Met |
| FR-26 | A courier, a vehicle, and one open shift can be recorded. A second shift on another vehicle is rejected. A location before a shift is rejected. | Must | Brief | Met |
| FR-27 | The live position is stored for the open shift and can be read back. | Must | Brief | Met — Redis key `fleet:courier:{id}:location`. |
| FR-28 | A delay on the open shift is `BREAKDOWN`, `TRAFFIC`, or `OTHER`. Breakdown marks the vehicle `BROKEN`. An open incident is returned again instead of duplicated. | Must | Brief | Met |

### Delay assistant and chat

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-29 | A delay plan ranks the affected parcels and stores a draft customer message per parcel. A second draft for the same open incident returns the same plan. | Must | Brief, Vision | Partial — rank is the order the caller sent. The draft text is a fixed sentence. |
| FR-30 | A manager can approve or reject a pending plan. The opposite decision after that is rejected. Approval alone does not move stops. | Must | Brief | Met |
| FR-31 | Applying an approved plan replaces that courier's route for the date and stores the new route on the plan. Applying again returns the same route. A pending or rejected plan cannot be applied. | Must | Brief | Met |
| FR-32 | The assistant answers "where is this parcel?" and "how many deliveries are late today?" from shipment and analytics data. | Should | Vision | Met — the wording must contain the tracking number, or the phrase "late today". |
| FR-33 | The assistant also answers which courier has the most stops left, and summarizes the week's on-time rate. | Should | Vision | Open |
| FR-34 | Guide mode explains the next step and does not submit anything. Prepare mode shows a draft and waits for confirmation before any write. | Must | Vision | Partial — both modes return a fixed sentence and do not fill a form. |
| FR-35 | A chat answer includes only data that role may see. | Must | Vision | Open |
| FR-36 | A later model call may choose the action. The services keep the same actions either way. | Should | Progress review | Open |

### Messages, reports, demo, partner

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-37 | Each scan can be read back as an in-app message for that tracking number. | Must | Brief | Met — channel `WS`. |
| FR-38 | An email is marked sent only after a mail provider accepts it. | Should | Progress review | Open — channel `EMAIL` is stored as sent immediately. |
| FR-39 | A Larger organization can register a webhook URL and an event list. The secret is never returned. The same organization and URL returns the existing endpoint. | Must | Brief | Met |
| FR-40 | A queued webhook is signed and posted. Success is `SENT`. A client error is `FAILED` with no retry. An unreachable partner or a server error can be retried up to 3 times. A sent delivery is not posted again. | Must | Brief, Progress review | Partial — the code compiles. Retry still needs one notification rebuild and `test-webhook.sh`. |
| FR-41 | A day report stores delivery, fleet, and warehouse counts. The same day replaces them. A missing day is a not-found result. A negative count is rejected. | Must | Brief | Met — the caller posts the numbers. The service does not read the other databases. |
| FR-42 | One simulation action plays a demo story and leaves a pending plan a manager can approve. | Must | Vision | Partial — `POST /simulations` stores a script. `POST /simulations/live` books a real parcel and leaves a pending plan. No screen is wired. The presenter still has two calls, not one button. |
| FR-43 | A Larger partner can book, fetch a label, track, and reschedule through `/partner/v1`, scoped to their organization. | Should | Brief | Open |
| FR-44 | Three fronts exist: a customer portal, a courier app, and an operations console. The customer does not see the fleet map or plan approval. | Must | Vision | Open — `frontend/` is not wired. |

---

## 6. Use cases

Each use case is a slot. Fill **Open** rows before calling the case agreed. **Postcondition** is the rule a test should assert.

### UC-01 Register and log in

- **Actor:** Customer, courier, or manager.
- **Pre:** The email is not already registered.
- **Main:** Register. Receive a token, role, organization, and plan. Log in again with the same password.
- **Alternate:** Wrong password is rejected. A duplicate email is rejected.
- **Post:** The password is hashed. The token matches the stored role and organization.
- **Covers:** FR-01, FR-02, FR-03. **Status:** Met, except role choice is still the caller's (BR-02).

### UC-02 Book, label, and track

- **Actor:** Customer.
- **Pre:** Logged in. Organization is on a plan that includes booking.
- **Main:** Book. Receive a tracking number and a printable label. Open the parcel and see `CREATED`, then each later scan on a timeline.
- **Alternate:** Unknown tracking number returns not found.
- **Post:** The shipment belongs to that organization. Another organization cannot read it.
- **Covers:** FR-09, FR-10, FR-11, FR-16, FR-17. **Status:** Partial — book and track work. The label is a stub. The read is not limited by organization.

### UC-03 Arrive, sort, and go out for delivery

- **Actor:** Warehouse staff, then courier. v1 has no separate warehouse role, so this is a manager or the simulation.
- **Pre:** Shipment is `CREATED`. Warehouse exists.
- **Main:** Arrive, then sort onto a route. Plan the courier's stops. Courier starts a shift and scans pickup, then delivery.
- **Alternate:** Sort before arrive is rejected. A second sort is rejected. A location before a shift is rejected.
- **Post:** Status is `DELIVERED` or `FAILED`. History contains the scans. Each scan has one in-app message.
- **Covers:** FR-18, FR-20, FR-21, FR-23, FR-26. **Status:** Met for the happy path. The closing rule in UC-04 is not met.

### UC-04 Close a shipment

- **Actor:** Customer (cancel) or courier (deliver or fail).
- **Pre:** Shipment is not already closed.
- **Main:** Cancel, or scan `DELIVERED`, or scan `FAILED`.
- **Alternate:** A later scan or status patch is rejected. A second cancel returns the closed row.
- **Post:** The status does not change again.
- **Covers:** FR-14, FR-15, FR-19. **Status:** Open.
- **Open:** Who may cancel, and until which status. Whether `FAILED` is terminal or may become `RESCHEDULED`. See OQ-01 and OQ-02.

### UC-05 Report a delay and approve a new route

- **Actor:** Courier, then the delay agent, then a manager.
- **Pre:** Courier has an open shift. Parcels are on that courier's route.
- **Main:** Courier reports breakdown, traffic, or other. A pending plan is stored with ranked parcels and draft messages. Manager approves. Apply replaces the route. Each parcel gets one delay message.
- **Alternate:** Reject leaves the live route as it was. A second apply does not send another message. If notification is down, the new route still stands.
- **Post:** The van, the plan, the proposal, and the parcel status agree. Clearing the incident does not leave a `DELAYED` parcel with an open plan.
- **Covers:** FR-25, FR-28, FR-29, FR-30, FR-31. **Status:** Partial — approve, reject, and apply work. Clearing the van does not close the plan or the parcel. See BR-08.

### UC-06 Ask the chat bar

- **Actor:** Customer or manager.
- **Pre:** Logged in.
- **Main:** Ask where a parcel is, or how many deliveries are late today. The reply uses stored data.
- **Alternate:** Guide and Prepare do not write. A missing parcel or a missing day is said in the reply. If a downstream service is down, the chat is still stored.
- **Post:** The answer contains only rows that role may see.
- **Covers:** FR-32, FR-34, FR-35. **Status:** Partial.

### UC-07 Run the demo

- **Actor:** Presenter (manager).
- **Pre:** Stack is up. Sample warehouse can be created.
- **Main:** One action books parcels, moves them through the warehouse, draws a route, reports a breakdown, and leaves a plan. Presenter approves. The map shows the new route.
- **Alternate:** A failed downstream call is stored on the run. The presenter is not left with several simulation knobs.
- **Post:** The audience can see status, map, counts, and the plan.
- **Covers:** FR-42, FR-44. **Status:** Partial — the live API does the booking and the pending plan. The screen and the single button do not exist.

### UC-08 Partner status push

- **Actor:** Partner system.
- **Pre:** Organization is on Larger. A webhook is registered for the event.
- **Main:** A status change posts a signed body to the partner URL.
- **Alternate:** Unreachable or server error may be retried up to 3 times. A client error is not retried. The secret is not in any read API.
- **Post:** The delivery row matches what the partner received.
- **Covers:** FR-39, FR-40, FR-43. **Status:** Partial — signing and retry exist. `/partner/v1` and plan enforcement do not.

### UC-09 Reset a password and keep a session

- **Actor:** Any human user.
- **Pre:** An account exists for the email.
- **Main:** Request a reset, set a new password, log in, refresh without typing the password again, then log out.
- **Alternate:** An old token after reset or logout is rejected. A reset for an unknown email does not reveal whether the account exists.
- **Post:** Only the new password works. The logged-out token does not.
- **Covers:** FR-04, FR-05. **Status:** Open.

---

## 7. Business rules

These are the process rules. A requirement can be "built" and still break a rule. The status here is whether the rule is enforced.

| ID | Rule | Status |
|---|---|---|
| BR-01 | User-facing writes return without depending on a later fan-out. A down notification service does not roll back a scan, a route change, or a stored chat. | Met |
| BR-02 | The caller does not pick a privileged role. Creating a manager or a courier is a manager action, or an invite. Self-serve registration creates a customer. | Open — register accepts `CUSTOMER`, `COURIER`, or `MANAGER`. |
| BR-03 | `DELIVERED` and `CANCELLED` are terminal. | Open |
| BR-04 | A closed shipment rejects later scans and status patches. | Open |
| BR-05 | The same seed input returns the existing row: same user, warehouse code, plate, open shift, open delay, pending plan, webhook URL, and an already-approved proposal. | Met |
| BR-06 | A webhook secret is stored and is not returned. A `SENT` delivery is not posted again. | Met |
| BR-07 | A manager approves before a delay changes the live route. The agent only drafts. | Met |
| BR-08 | Clearing a delay, rejecting the plan, or finishing the new route leaves one agreed status on the parcel and the van. | Open — clearing the incident updates the van only. |
| BR-09 | Partners see their organization's status and ETA, not fleet GPS, other shippers, or plan approval. | Open |
| BR-10 | Guide and Prepare never submit a write. The user confirms first. | Partial — they do not write, and they also do not prepare a real draft. |
| BR-11 | Analytics numbers are either derived from the other services or clearly hand-entered. They are not presented as a live rollup until they are derived. | Open — counts are posted by the caller. |

---

## 8. Non-functional requirements

| ID | Requirement | Priority | Status |
|---|---|---|---|
| NFR-01 | Class scope is one city, one warehouse, and a simulated fleet. | Must | Met as a product limit. The software does not stop a second warehouse from being created. |
| NFR-02 | Each service owns one MySQL schema. No cross-database foreign keys. Services call each other by HTTP. | Must | Met |
| NFR-03 | Local demo runs with Docker Compose MySQL and Redis. Nacos is optional and off for a normal start. | Must | Met |
| NFR-04 | Passwords are hashed with BCrypt. Login is stateless. | Must | Met — hashing and stateless login exist. Refresh and logout do not (FR-05). |
| NFR-05 | Webhook bodies are HMAC-SHA256. Connect and read time out in a few seconds so one slow partner does not hold the request. | Must | Met |
| NFR-06 | Sample data may stand in for a live city. Tracking numbers, the demo warehouse, and the demo courier are enough for the script. | Must | Met |
| NFR-07 | A presenter can restart the demo. Repeat runs do not fail on the same warehouse, courier, or webhook. | Should | Met |
| NFR-08 | The stack stays up when the machine is tight. App heaps are small, database pools are small, and a full image rebuild of every service is not the normal check. | Should | Met — pools and heaps are set. Nacos is behind a profile. |
| NFR-09 | Secrets (database password, JWT secret, webhook secret) are not written into the progress log, this file, or API responses. | Must | Met for this file and for webhook reads. |
| NFR-10 | Frontends and partners call the gateway, not eleven ports. | Must | Open — tests call service ports because the gateway does not check a token or discover services. |

---

## 9. Data the product must keep

Owned by the service named. This is the requirement, not a column list. Column detail stays in each `V1__init.sql`.

| Data | Owner | Must remember |
|---|---|---|
| Organization, plan, user, role, membership | user-service | Plan name, owner, hashed password. Refresh token once FR-05 exists. |
| Shipment and current status | shipment-service | Organization, parties, tracking number, promised window, terminal flag once FR-14 exists. |
| Scan history | tracking-service | Append-only event, actor, time, place, failure reason. |
| Warehouse, dock scan, sort, backlog | warehouse-service | A parcel is not sorted before it arrives. |
| Courier, vehicle, shift, delay | fleet-service | One open shift. Vehicle `AVAILABLE`, `IN_USE`, or `BROKEN`. Live point is Redis, not MySQL. |
| Route, stops, proposal | routing-service | Planned, superseded, and the applied route id on a proposal. |
| Outbox, webhook endpoint, delivery | notification-service | Channel, target, sent or failed, signature result, attempt, next retry. |
| Delay plan, chat | ai-agent-service | Pending, approved, or rejected. Proposed route id. Chat mode and tool trace. |
| Daily counts | analytics-service | One row set per day, replace on rewrite. |
| Simulation run | simulation-service | Each play is a new run. A failed step is stored. |

---

## 10. External interfaces

| Interface | Required behavior | Status |
|---|---|---|
| Browser and courier client | Three roles, through the gateway, with the token. | Open |
| Partner `/partner/v1` | Book, label, track, reschedule for one organization. | Open |
| Partner webhook | Signed POST, event filter, retry rules in FR-40. | Partial |
| Maps | Distance, traffic, and road geometry for ETAs and the polyline. | Open — stand-in geometry is what the map API returns. |
| Mail | Accept or reject a message. `SENT` only on accept. | Open |
| LLM | Return an action `understand()` already knows. | Open — keyword match only. |
| SMS gateway | Not required until OQ-05 is decided. | Open |

---

## 11. Assumptions

- The graded demo may use sample parcels, one warehouse code, and a fictional courier.
- Direct HTTP between services is the current integration. RocketMQ is the brief's later fan-out, not a behavior the UI depends on yet.
- A fixed polyline is acceptable until a maps provider is chosen.
- Keyword chat is acceptable until a model is connected, for the two questions FR-32 names.
- The operator brand in sample data may read DEE-Go.
- One frontend codebase may host all three roles. The original note mentioned Vue for the portal and console and uni-app for the courier. See OQ-06.

---

## 12. Constraints

- Java 17, Spring Boot 3.2, one Maven module per service, Flyway for schema only. Seed data stays in the test scripts.
- Group id `com.deego`. Ports 8080–8090 as in the brief.
- Local MySQL is the workshop database. Redis holds live GPS.
- Do not put a business write inside a transaction that also calls another service, except where a failure must roll back the local row (warehouse arrive and sort do this on purpose).
- The class build does not include payments, international lanes, or a second warehouse as a product feature.

---

## 13. Open questions

Answer these in the decision log. Until then, do not treat the guessed option as a requirement.

| ID | Question | Why it blocks a rule |
|---|---|---|
| OQ-01 | Is `FAILED` terminal, or can that shipment be rescheduled? | BR-03 and UC-04. The brief has both `FAILED` and reschedule. |
| OQ-02 | Who can cancel, and until which status? Customer only before `OUT_FOR_DELIVERY`, or a manager at any time before `DELIVERED`? | FR-14. |
| OQ-03 | Can anyone with a tracking number read status, or only the owning organization? | FR-16 and a public tracking page. |
| OQ-04 | After logout, must the access token die immediately, or is it enough that refresh stops and the access token expires? | FR-05. Set the access-token lifetime here. |
| OQ-05 | Is email required for the demo, and is SMS in v1 at all? Which provider? | FR-38. A log-only provider still needs the sent-versus-failed rule. |
| OQ-06 | One frontend, or a separate courier client? | FR-44. |
| OQ-07 | Must analytics be derived before the console, or may the demo post counts? | BR-11. |
| OQ-08 | Is RocketMQ required for grading, or is direct HTTP acceptable for v1? | NFR-02's event half. |
| OQ-09 | Which maps provider, and is the stand-in line acceptable on demo day? | FR-24. |
| OQ-10 | Who may create a courier or a manager account? | BR-02. |

---

## 14. Traceability

| Area | Requirements | Use case | Backend home | Gap to close first |
|---|---|---|---|---|
| Identity | FR-01–FR-08 | UC-01, UC-09 | user-service, gateway | FR-04, FR-05, FR-07 |
| Shipment life cycle | FR-09–FR-16, FR-19 | UC-02, UC-04 | shipment-service, tracking-service | FR-14, FR-15 |
| Warehouse and route | FR-20–FR-25 | UC-03, UC-05 | warehouse, routing | FR-24 if the demo needs roads |
| Fleet and delay | FR-26–FR-31 | UC-05 | fleet, ai-agent, routing | BR-08 |
| Chat | FR-32–FR-36 | UC-06 | ai-agent | FR-35 before any customer-facing chat |
| Messages | FR-37–FR-40 | UC-08 | notification | Confirm FR-40 on a rebuilt image |
| Report and demo | FR-41, FR-42 | UC-07 | analytics, simulation | One button, when the frontend starts |
| Partner and plans | FR-08, FR-43 | UC-08 | gateway, shipment | Plan checks, then `/partner/v1` |
| Screens | FR-44 | UC-07 | frontend | Not in the current backend pass |

---

## Decision log

| Date | IDs | Decision |
|---|---|---|
| 2026-12-09 | — | Scaffold written from the brief, the frontend vision, and the 2026-12-08 progress review. No open question is answered yet. |

Add the next decision above this note. Example: `2026-12-09 | OQ-01, BR-03 | FAILED is not terminal. A manager may reschedule it once. DELIVERED and CANCELLED stay terminal.`
