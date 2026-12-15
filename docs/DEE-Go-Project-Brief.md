# DEE-Go — Project Brief

**Product name:** DEE-Go  
**Repo folder:** `Desktop/ME`  
**Backend folder:** `ME/DEE-Go`  
**Frontend folder:** `ME/frontend`  
**Stack:** Java 17, Spring Boot 3, Spring Cloud / Spring Cloud Alibaba, MyBatis-Plus (planned), Flyway, MySQL, Redis, RocketMQ, Nacos, Vue 3 / existing frontend  
**Class scope:** One city, one warehouse, simulated fleet demo  

This document is for sharing with a teammate. It covers what we are building, how the backend is shaped, how a parcel moves, what each service owns, the database layout, extra features, and how to split the work.

---

## 1. What DEE-Go is

DEE-Go is a last-mile logistics platform. It covers a parcel’s journey from booking through warehouse sorting, routing, courier delivery, and exception handling.

**Problem.** A truck breakdown or traffic jam can delay many parcels. Managers find out late, customers are not warned, and reassignment happens by phone.

**Goals**

- Customers book shipments, print labels, track or reschedule online.
- Couriers get an optimized stop list, barcode scanning, and one-tap delay reporting.
- Operations managers get a live console for fleet health, warehouse load, and SLA compliance.
- An AI agent helps resolve delays: find affected parcels, recalculate ETAs, notify customers, propose re-routes for manager approval.

**Out of scope for v1:** payments, international shipping, multiple warehouses, connecting to outside carrier companies.

**Operator in the demo:** DEE-Go runs the warehouse, couriers, and vehicles (fictional operator branding can also appear as “Sahara Deliveries” in sample data if useful). Shippers are customers on SaaS plans.

---

## 2. Simple workflow (happy path)

1. **Book** — Customer (or partner API) creates a shipment. `shipment-service` assigns a tracking number and label.
2. **Arrive / sort** — Parcel is scanned at the warehouse. `warehouse-service` sorts it onto a route; `tracking-service` records the events.
3. **Plan routes** — `routing-service` builds stop lists and ETAs (Maps API when available).
4. **Deliver** — Courier starts a shift in `fleet-service`, follows stops, scans pickup/delivery in `tracking-service`.
5. **Notify** — Status changes go out via `notification-service` (SMS/email/in-app; webhooks for partners).
6. **Report** — `analytics-service` rolls up on-time / late / backlog for the console and AI answers.

### Delay path

1. Courier reports breakdown → `fleet-service` publishes `DelayReported`.
2. `ai-agent-service` ranks affected parcels, asks routing/Maps for new ETAs, finds nearby capacity, drafts customer messages, stores a **plan**.
3. Manager reviews on the operations console and **approves or edits**.
4. Only then does `routing-service` change live stops; notifications go out.

**Rule of thumb:** User-facing requests return quickly from one service. Fan-out work (notify, analytics, AI) happens on **RocketMQ** after the write.

---

## 3. Actors

### Humans

| Actor | Frontend | Main jobs |
|---|---|---|
| Customer | Customer Portal (web) | Register, book, label, track, reschedule, get delay alerts |
| Courier | Courier App (mobile / uni-app or web PWA) | Shift, scan, stop list, mark done/failed, report delay |
| Operations manager | Operations Console (web) | Fleet map, warehouse, SLA, approve AI plans, manage couriers/vehicles |

### Systems

| Actor | Role |
|---|---|
| Delay Resolution Agent (AI) | Incident plans + chat/search tools |
| Maps API (e.g. Amap) | Distances, traffic, route geometry |
| LLM API (e.g. DeepSeek / Qwen) | Reasoning and customer message drafts |
| Notification gateway | SMS / email delivery |

---

## 4. Architecture

```text
Customer Portal / Courier App / Ops Console / Partner systems
                         |
                 Spring Cloud Gateway  (:8080)
                         |
     +-------------------+-------------------+
     |         Nacos (registry + config)      |
     +-------------------+-------------------+
           | Feign / events |
   user | shipment | tracking | warehouse | fleet
   routing | notification | ai-agent | analytics | simulation

MySQL (one DB per service)   Redis (live GPS)   RocketMQ (events)
```

**Principles**

- Frontends and partners call **only** the gateway.
- Each business service owns its **own MySQL schema**. No cross-service foreign keys.
- Sync calls for answers the user is waiting on; **events** for everything else.
- Nacos: service discovery + shared config. Docker Compose starts infrastructure and apps.
- Sentinel (planned): rate limits / circuit breaking at the gateway.

### Services and ports (local)

| Service | Port | Database |
|---|---|---|
| api-gateway | 8080 | none |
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

### Maven / package naming

- **GroupId:** `com.deego` (all modules)
- **Parent folder / product:** `DEE-Go`
- **Artifacts:** one per service (`user-service`, `shipment-service`, …)
- There is **no** single runnable “main” Spring Boot app that contains everything. The parent is a Maven aggregator (optional `pom` packaging), not a twelfth business service.

---

## 5. What each service owns

| Service | Owns | Publishes (examples) |
|---|---|---|
| user-service | Users, roles, organizations, SaaS plan, API clients, JWT login | — (tokens checked at gateway) |
| shipment-service | Booking, tracking number, label, reschedule, current status, org id | `shipment.booked`, reschedule events |
| tracking-service | Append-only scan history | `parcel.status_changed` |
| warehouse-service | Arrival, sort-to-route, backlog | `parcel.sorted`, backlog |
| fleet-service | Couriers, vehicles, shifts, delay incidents; GPS in **Redis** | `delay.reported`, location updates |
| routing-service | Routes, stops, ETAs, polyline, proposed routes | `route.updated`, `eta.recalculated` |
| notification-service | SMS/email/WS outbox, partner webhooks | delivery receipts |
| ai-agent-service | Delay plans, chat sessions | `reroute.proposed` |
| analytics-service | Daily stats for charts and AI answers | — |
| simulation-service | Demo run history; drives other services on a timer | uses same events as real flow |
| api-gateway | Auth check, routing, plan/scope limits | — |

### Shipment status vocabulary

`CREATED` → `AT_WAREHOUSE` → `SORTED` → `OUT_FOR_DELIVERY` → `DELIVERED` or `FAILED`  

Side states: `RESCHEDULED`, `DELAYED`.

---

## 6. Partner API and SaaS plans

Partners (larger shippers) integrate their own store/WMS through the **same gateway**, e.g. `/partner/v1`, scoped to their organization.

| Their system | Call |
|---|---|
| Create shipment | `POST /partner/v1/shipments` |
| Label | `GET /partner/v1/shipments/{trackingNo}/label` |
| Track | `GET /partner/v1/shipments/{trackingNo}` |
| Reschedule | `POST /partner/v1/shipments/{trackingNo}/reschedule` |
| Push updates | Webhook `parcel.status_changed` (HMAC) |

**Plans** (stored on organization in `user-service`; enforced at gateway)

| Plan | Can do |
|---|---|
| Small | Book, label, track on website |
| Growing | Bulk create, staff invites, reports, automatic updates |
| Larger | Partner API + webhooks, higher rate limits |

Partners see **their** parcels’ status/ETA/exceptions — not raw fleet GPS, other shippers’ data, or re-route approval (that stays on the ops console).

---

## 7. Extra product features (planned)

1. **Delivery routes on a map** — Stops, parcels, ETAs from `routing-service`; live position from Redis/`fleet-service`. Proposed route shown until manager approves.
2. **One-button Run Simulation** — `simulation-service` plays a fixed script (sample parcels, warehouse, few couriers). Animates stages, map, charts, then a delay + AI plan. Presenter mainly clicks **Run Simulation**, then **Approve**.
3. **AI delivery assistant** — Delay agent as above; plan visible in UI; manager approves.
4. **One AI search/chat bar** — Same `ai-agent-service`, request path. Answers from allowed data. Modes: answer, **Guide me** (highlight UI), **Prepare it for me** (draft form; user confirms before submit).
5. **Operations data** — Status history, promised vs actual times, stop progress, delay reasons, courier/vehicle activity, warehouse backlog — enough for dashboards and AI.
6. **SaaS plans** — As above.

---

## 8. Database / Flyway

- **Tool:** Flyway  
- **Location per DB service:**  
  `DEE-Go/<service>/src/main/resources/db/migration/V1__init.sql`  
  (two underscores: `V1__init.sql`)
- **api-gateway:** no database, no Flyway dependency.
- Each service’s `application.yml` points at its own DB (`user_db`, `shipment_db`, …).

### Table summary

**user_db:** `organization`, `app_user`, `organization_member`, `api_client`, `refresh_token`  

**shipment_db:** `shipment`  

**tracking_db:** `tracking_event`  

**warehouse_db:** `warehouse`, `dock_scan`, `sort_assignment`, `backlog_snapshot`  

**fleet_db:** `courier`, `vehicle`, `shift`, `delay_incident` (GPS in Redis)  

**routing_db:** `route`, `route_stop`, `proposed_route`  

**notification_db:** `notification_outbox`, `webhook_endpoint`, `webhook_delivery`  

**ai_agent_db:** `delay_plan`, `chat_session`, `chat_message`  

**analytics_db:** `daily_delivery_stats`, `daily_fleet_stats`, `daily_warehouse_stats`  

**simulation_db:** `simulation_run`, `simulation_step_log`  

Full `CREATE TABLE` SQL lives in each service’s `V1__init.sql` (already added in the repo).

---

## 9. Planned code shape (backend)

Typical layout inside a service (example `shipment-service`):

```text
shipment-service/
  pom.xml
  src/main/java/com/deego/.../
    ShipmentServiceApplication.java
    controller/          # REST
    service/             # business logic
    mapper/ or repository/
    domain/ or entity/
    dto/
    messaging/           # RocketMQ produce/consume
    config/
  src/main/resources/
    application.yml
    db/migration/V1__init.sql
```

**Dependencies (conceptual)**

- Every DB service: Web, Actuator, Validation, MySQL, Flyway, (Lombok optional), later Nacos + MyBatis-Plus + RocketMQ as needed  
- Feign on services that call siblings  
- Redis on `fleet-service` (and optional cache elsewhere)  
- Gateway: Spring Cloud Gateway + JWT/resource-server style validation (**not** Authorization Server)  
- `ai-agent-service`: Spring AI + Feign tools + RocketMQ consumer  
- Manual (not always on start.spring.io): Spring Cloud Alibaba Nacos, Sentinel, RocketMQ, MyBatis-Plus, Spring AI  

**Learning approach:** teammates paste and understand backend snippets; frontend implementation can be driven more directly in `ME/frontend` once APIs stabilize.

---

## 10. Workload split (suggested)

| | Person A — platform + shipment spine | Person B — ops + AI + demo |
|---|---|---|
| Services | Gateway, user, shipment, tracking, notification, shared/common | warehouse, fleet, routing, ai-agent, analytics, simulation |
| Owns | Auth, orgs/plans, booking, labels, scans, notify/webhooks | Sort, GPS, routes/map DTOs, delay AI, chat API, Run Simulation |
| Frontend | Partner API docs + plan limits | Console/map/sim wiring; shared UI work |

### Phases

| Phase | Outcome |
|---|---|
| 0 | Repo layout, Compose (MySQL, Redis, RocketMQ, Nacos), empty apps wired |
| 1 | Login, org/plan, book, label, tracking number |
| 2 | Scans update status + notifications |
| 3 | Routes + map payload |
| 4 | Delay AI + Approve + simulation + chat API |
| 5 | Frontends + one-button demo polish |

---

## 11. Current setup checklist (as of Dec 2026)

- [x] Repo `ME` with `DEE-Go/` services and `frontend/`
- [x] GroupId `com.deego`, per-service artifacts
- [x] Flyway `V1__init.sql` under each DB service
- [x] Flyway deps on DB service POMs
- [ ] Remove Flyway/MySQL from `api-gateway` if still present
- [ ] Fix gateway OAuth dependency: prefer **resource server / JWT validation**, not Authorization Server
- [ ] `application.yml` per service (ports + datasource + Flyway)
- [ ] Docker Compose for MySQL / Redis / RocketMQ / Nacos
- [ ] Nacos discovery on each service
- [ ] Business APIs, events, AI, simulation, frontend wiring

---

## 12. How to talk about it in one minute

DEE-Go is a Spring Cloud last-mile platform. Everything enters through an API gateway. Each microservice owns its database and evolves a parcel from booking to delivery. Delays are handled asynchronously: the courier reports once, an AI service proposes a plan, and a manager approves before routes and customer messages change. A partner API and SaaS plans let shippers plug in their own systems. For the class demo, one Run Simulation button plays the whole story on a map and dashboard.

---

*Document generated for teammate sharing. Update the checklist as you complete phases.*
