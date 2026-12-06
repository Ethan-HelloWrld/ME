# DEE-Go Service Startup Incident

**Date:** 2026-12-06

## Summary

The DEE-Go live test suite is failing to reach the user, shipment, and tracking services. The test script returns `curl: (52) Empty reply from server` for health checks on ports 8081, 8082, and 8083. The services appear as Docker containers that are up but in `health: starting` or `unhealthy`, while MySQL and Redis are healthy.

This incident is unresolved. The available evidence shows a combination of Nacos startup and registration problems, slow service startup, and at least one MySQL communication timeout for the tracking service. It does not establish a single final root cause.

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

## Current Code and Configuration

The current workspace-level Compose file contains:

- Nacos discovery disabled for application services.
- The corrected Nacos heap settings.
- Nacos as a health-checked dependency for application services.
- MySQL and Redis health checks that report healthy.

A direct container start can bypass Compose dependency gates, but this does not prove the application stack is ready and should not be treated as a resolved deployment.

## What Remains to Be Investigated

1. Confirm why Nacos port 8848 may remain unavailable long after the Nacos banner appears.
2. Remove or conditionally relax application dependency on Nacos if discovery is intentionally disabled.
3. Confirm whether tracking, shipment, and user services actually emit Spring Boot startup/completion logs after restart.
4. Inspect MySQL connectivity and transaction behavior for tracking-service startup.
5. Inspect Docker resource usage and container resource limits because the earlier JVM memory failure and high aggregate CPU usage may be contributing.
6. Run the health script repeatedly until each service reports HTTP 200, rather than relying on container `Up` status.

## Suggested Next Discriminating Check

Start only MySQL and the three test services without Compose waiting on Nacos, then wait for logs and probe each endpoint:

```bash
for port in 8081 8082 8083; do
  curl -i --max-time 10 "http://localhost:$port/actuator/health"
done
```

A successful response will isolate the remaining failure to Nacos or Compose orchestration. A continued empty reply or connection failure will show that Spring startup or database initialization is blocking the services independently of Nacos discovery.

## Status

**Unresolved.** Nacos heap configuration is corrected in the Compose file and was applied to a recreated Nacos process. Nacos discovery was also disabled in application configuration. However, the full integration suite still fails and the services do not reliably provide health endpoints.
