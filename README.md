# DEE-Go

Last-mile logistics platform. The gateway on port 8080 is the front door. Each service owns its own MySQL database. Shipment runs as two copies so the gateway can balance bookings. Nacos is the registry. A stored scan publishes `parcel-status-changed` on RocketMQ, and notification-service writes the in-app message.

## Requirements

- Docker Desktop with Compose v2
- About 5GB free before a full image build
- Node.js 22 or newer, only for the frontend

Java and Maven run inside the service images. You do not need them on the host to start the stack.

## Configure

From the repo root:

```bash
cp .env.example .env
```

Set `DB_PASSWORD` and `JWT_SECRET` in `.env`. Generate the signing secret with:

```bash
openssl rand -base64 32
```

The same `JWT_SECRET` is used by the account service and the gateway. Do not commit `.env`.

`./setup.sh` creates `.env` from the example when it is missing, then checks that `DB_PASSWORD` and `JWT_SECRET` are set.

## Run the stack

Nacos is not started by a normal Compose up. Start it first and wait until it is ready. Its tables live in the existing MySQL database `nacos`.

```bash
docker compose --env-file .env --profile nacos up --detach nacos
```

Wait until this prints the readiness body:

```bash
curl -fsS http://127.0.0.1:8848/nacos/v1/console/health/readiness
```

Then build and start the services. The first build compiles every image and takes a while.

```bash
docker compose --env-file .env up --build --detach
```

A port can open before the process is listening. Wait until a service answers `{"status":"UP"}`:

```bash
curl -sS --max-time 5 http://127.0.0.1:8080/actuator/health
```

Repeat that for `8081` through `8090`. An immediate empty reply means the process is still starting.

To rebuild one service after a code change:

```bash
docker compose --env-file .env up --build --detach tracking-service
```

`./run-all.sh` builds every image and then runs the full check suite. Prefer the commands above when you only need the stack, or one service.

### Frontend

The gateway screen signs in and lists that branch’s shipments. From `frontend/`:

```bash
npm install --legacy-peer-deps --no-package-lock
npm run dev
```

Open the URL Vite prints, normally `http://127.0.0.1:3000`. Dev requests go through the Vite proxy to `http://localhost:8080`.

Leave `VITE_USE_MOCK_API` unset or `false` to use the gateway. Set `VITE_USE_MOCK_API=true` in `frontend/.env.local` and restart Vite for the browser workspace. That workspace does not read the database. Seeded parcels show up on the gateway screen.

## Tests

The checks call each service on its own port. The stack, including Nacos, must already be up.

Run the full suite from the repo root:

```bash
bash DEE-Go/scripts/test-all.sh
```

It ends by loading the three demo parcels in `seed-check.sh` and prints `ALL CHECKS PASSED`.

One check is the matching script name:

```bash
bash DEE-Go/scripts/test-health.sh
bash DEE-Go/scripts/test-auth.sh
bash DEE-Go/scripts/test-shipment-tracking.sh
bash DEE-Go/scripts/test-chat.sh
bash DEE-Go/scripts/test-notification.sh
```

`test-notification.sh` books a parcel, stores an arrival scan, and expects the in-app `SCAN_ARRIVED` message. With RocketMQ up, that message is written from the `parcel-status-changed` event.

## Load balancing

Shipment runs twice. Both copies register in Nacos as `shipment-service` and share `shipment_db`. Port 8082 is only the first copy. The gateway sends a booking to either copy. The response header `X-Deego-Instance` is `shipment-1` or `shipment-2`.

Nacos must be ready and both copies must be registered. Then:

```bash
bash DEE-Go/scripts/test-balance.sh
```

The script checks that port 8082 answers as `shipment-1`, that the registry lists two shipment copies, and that eight bookings through `http://127.0.0.1:8080/api/shipments` reach both `shipment-1` and `shipment-2`.

To see one booking yourself, sign in through the gateway and send `POST /api/shipments` with `Authorization: Bearer <accessToken>`. The `X-Deego-Instance` header on that response names the copy that wrote the row.

## Seeding

`seed-data.sh` loads one organisation for the gateway screen: a dock, parcels at each stage, a courier, a van, today’s route, and a stored day report. User, shipment, tracking, warehouse, fleet, routing, and analytics must already answer `UP`.

```bash
bash DEE-Go/scripts/seed-data.sh
```

Sign in on the frontend with:

- Email: `ops@deego.test`
- Password: `secret12`

The account is Nadia Al-Mansoor, organisation DEE-Go Deliveries, on the main branch. Running the script again is safe. If that branch already has orders whose `externalOrderNo` starts with `SEED-`, it stops and prints the same login.

`seed-check.sh` is a separate checker used at the end of `test-all.sh`. It is not the loader.

## Ports

| Service | Port |
|---|---|
| Gateway | 8080 |
| User | 8081 |
| Shipment (first copy) | 8082 |
| Tracking | 8083 |
| Warehouse | 8084 |
| Fleet | 8085 |
| Routing | 8086 |
| Notification | 8087 |
| AI agent | 8088 |
| Analytics | 8089 |
| Simulation | 8090 |
| MySQL | 3307 on the host, 3306 in the container |
| Redis | 6379 |
| Nacos | 8848 and 9848 |
| RocketMQ nameserver | 9876 |

Host ports are bound to `127.0.0.1`. The second shipment copy has no host port.
