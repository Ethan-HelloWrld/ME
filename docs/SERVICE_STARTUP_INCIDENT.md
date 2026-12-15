# DEE-Go Service Startup Incident

**Opened:** 2026-12-06  
**Resolved:** 2026-12-07 22:50 (UTC+8)

## Summary

The live suite `./scripts/test-all.sh` was failing with `curl: (52) Empty reply from server` on ports 8081, 8082, and 8083. That is resolved. The suite now prints `ALL CHECKS PASSED`.

Curl 52 was Docker's published port with no JVM listening behind it. Services that still had Nacos discovery on aborted startup when the Nacos client was `STARTING` (`fail-fast` defaults to true) and then restarted in a loop. Nacos itself never opened 8848: on a Docker VM of about 3.8GB, its embedded Derby timed out. A later status-sync failure (JDK HTTP client cannot send PATCH) was fixed in the same pass so the suite's shipment assertions pass without Nacos.

The original notes below are the investigation record. The fix is in [Resolution](#resolution).

## Symptom

Running the integration suite from `DEE-Go`:

```bash
./scripts/test-all.sh
```

fails with:

```text
curl: (52) Empty reply from server
```

The suite begins with [test-health.sh](DEE-Go/scripts/test-health.sh), which checks:

- `http://localhost:8081/actuator/health`
- `http://localhost:8082/actuator/health`
- `http://localhost:8083/actuator/health`

The script can enter `http()` and receive no HTTP response headers, even though Docker reports listeners on all three host ports.

## What Was Observed

### 1. Docker listener state

A local listener existed for ports 8081, 8082, and 8083, but direct HTTP requests returned curl error 52.

### 2. Nacos registration failures

Service logs showed repeated Nacos failures, including:

```text
NacosException: Client not connected, current status:STARTING
```

Some logs also reported that the Nacos gRPC port 9848 could not be reached and that service startup stopped because registration failed.

### 3. Nacos memory exhaustion

Older Nacos logs contained repeated errors such as:

```text
java.lang.OutOfMemoryError: Java heap space
```

The original Nacos JVM flags included `-Xms128m -Xmx384m -Xmn512m`. This was conflicting configuration: the young-generation setting was larger than the maximum heap.

### 4. Tracking database timeout

The tracking-service log showed:

```text
Got timeout reading communication packets
```

This occurred during HikariCP pool initialization. This indicates that MySQL connectivity or the tracking startup environment needs separate validation even after Nacos issues are addressed.

### 5. Service startup duration

After restarting the services, they remained in `health: starting` for an extended period and did not consistently produce an actuator health response. In some attempts, containers were listening but remained unhealthy; in others, Compose recreated containers as `Created` and did not start them because Nacos was unhealthy.

## Attempts to Fix the Issue

### Increased Nacos heap settings

The workspace-level [docker-compose.yml](docker-compose.yml) Nacos environment was changed to:

```yaml
JVM_XMS: 256m
JVM_XMX: 768m
JVM_XMN: 256m
```

This configuration was later verified in the running Nacos process command line. The JVM showed the updated `-Xms256m -Xmx768m -Xmn256m` flags.

### Recreated Nacos and dependent services

Nacos and the user, shipment, and tracking services were recreated or restarted with Docker Compose. The service build was interrupted after it spent a long time downloading dependencies and compiling modules.

### Disabled Nacos discovery in application services

Because the services support `NACOS_ENABLED=false`, the Compose application environment was changed to:

```yaml
NACOS_ENABLED: "false"
```

The goal was to determine whether service startup could succeed without Nacos registration.

This restart bypassed Nacos registration, but the three containers were initially left in Docker's `Created` state because Compose still honored the `nacos` `depends_on` health condition. They were subsequently started directly by container name.

### Retried health checks and the full suite

After disabling discovery and starting the services directly:

- The symptom changed from curl error 52 to connection refused for port 8081.
- Direct service startup did not produce a stable actuator endpoint.
- Retrying [test-all.sh](DEE-Go/scripts/test-all.sh) continued to fail.

## Resolution

**Status: completed** on 2026-12-07. `bash DEE-Go/scripts/test-all.sh` printed `ALL CHECKS PASSED`. User, shipment, tracking, and warehouse were running with restart count 0.

### Root cause

1. **Empty reply.** Curl error 52 is a published host port whose process inside the container is not accepting HTTP. It was reproduced with a container that published a port and ran nothing but `sleep`. The same thing happened while app JVMs were down between crash-loop restarts.
2. **Registration abort.** Warehouse (and the other services still created with `NACOS_ENABLED=true`) failed in `NacosServiceRegistry.register` with `NacosException: Client not connected, current status:STARTING`. Spring Cloud Alibaba's `spring.cloud.nacos.discovery.fail-fast` defaults to true, so that exception failed `webServerStartStop` and the process exited. A throwaway container with `SPRING_CLOUD_NACOS_DISCOVERY_FAIL_FAST=false` and `NACOS_ADDR=127.0.0.1:1` logged `Failfast is false`, then `Started WarehouseServiceApplication`, and returned an HTTP response.
3. **Compose gate.** Apps `depends_on` Nacos with `condition: service_healthy`. Nacos never became healthy, so Compose could leave recreated apps in `Created`. The three test containers that did stay up had been recreated later with `NACOS_ENABLED=false`. Warehouse and the gateway were still `NACOS_ENABLED=true` from 2026-12-06 08:16 and kept restarting.
4. **Nacos never listened.** Inside `deego-nacos-1`, only Docker's DNS port was listening. After the banner, startup died with `load derby-schema.sql error` / `java.sql.SQLTimeoutException: Login timeout exceeded`. `docker stats` showed a 3.827GiB VM limit. Nacos was configured for `-Xmx768m` and was using hundreds of megabytes at over 300% CPU, next to eleven app JVMs, MySQL, Redis, and an older extra container `deego-nacos` that also published 8848 and 9848. Both Nacos containers were stopped.
5. **MySQL pressure.** `Max_used_connections` was 102 and `Threads_connected` was 101, against `max_connections` 151. Hikari's default pool is 10, and eleven services open that many. Health checks were taking more than 10 seconds while dead connections were discarded, which is long enough for the suite's curl timeout.
6. **Status sync after the port was fixed.** With discovery off, Feign had no `shipment-service` instance (`No servers available`). Pointing it at `http://shipment-service:8082` reached shipment, then failed with `Invalid HTTP method: PATCH` because Feign's default JDK client cannot send PATCH. Adding `feign-hc5` fixed that. A throwaway tracking process on port 18083 changed `DG20261207-5724` from `CREATED` to `AT_WAREHOUSE` before the tracking image was replaced.

### Changes

| Place | Change |
|---|---|
| Every service `application.properties` and gateway `application.yml` | `spring.cloud.nacos.discovery.fail-fast=false` |
| `docker-compose.yml` app env | `NACOS_ENABLED=false`, `SPRING_CLOUD_NACOS_DISCOVERY_FAIL_FAST=false`, Hikari maximum pool 3 and minimum idle 1 |
| Compose dependencies | Apps wait only for a healthy MySQL. Fleet also waits for Redis. They do not wait for Nacos. |
| Nacos service | Compose profile `nacos`, so a normal `docker compose up` does not start it. Heap is `-Xms128m -Xmx384m -Xmn128m`. Start later with `docker compose --profile nacos up -d nacos`. |
| `tracking-service` | `SHIPMENT_SERVICE_URL=http://shipment-service:8082` (also passed as a system property for the image that was already built). Dependency `io.github.openfeign:feign-hc5`. `spring.cloud.openfeign.httpclient.hc5.enabled=true`. |
| `DEE-Go/scripts/test-health.sh` | Retries health for up to 36 attempts, 5 seconds apart, so the first empty reply during boot does not fail the suite. `*.sh` is gitignored, so this file is not part of a normal commit. |

The tracking image used by Compose was rebuilt from the new jar (`deego-tracking-service:latest`) and the tracking container was recreated. The other service images did not need a rebuild: fail-fast and the pool size are environment variables.

### Verification

`bash DEE-Go/scripts/test-all.sh` on 2026-12-07:

- user, shipment, and tracking health `UP`
- register, login, and wrong password `401`
- create shipment `CREATED`, unknown tracking number `404`, event type `NOPE` returns `400`
- `ARRIVED` → shipment `AT_WAREHOUSE`, `SORTED` → `SORTED`, `OUT_FOR_DELIVERY` → `OUT_FOR_DELIVERY`, `DELIVERED` → `DELIVERED`, history length 4
- seed parcels: candles `SORTED` (`ORD-1001`), books `OUT_FOR_DELIVERY` (`ORD-1002`), tea `DELIVERED` (`ORD-1003`)

### Still true, and not a failure of this fix

Nacos is not part of the running test stack. Gateway routes that use `lb://` will not resolve a service until Nacos is started and `NACOS_ENABLED=true`. The direct shipment URL on tracking should be removed when discovery is turned back on, or Feign will keep calling that one address instead of the registry.
