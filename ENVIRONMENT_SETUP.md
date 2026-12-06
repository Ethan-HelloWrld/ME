# DEE-Go Environment Setup Guide

This document explains how to manage environment variables and secrets for DEE-Go.

## Quick Start

### 1. Run the Setup Script

```bash
./setup.sh
```

This will:
- Create a `.env` file from the `.env.example` template
- Validate that required environment variables are set
- Guide you through the next steps

### 2. Configure Your Secrets

Edit `.env` with your actual values:

```bash
nano .env
```

Fill in:
- `DB_PASSWORD` - Your local MySQL password (usually `root` for dev)
- `JWT_SECRET` - A strong random key for token signing
- `NACOS_ADDR` - Service registry address (usually `127.0.0.1:8848`)
- Other optional variables as needed

### 3. Start Services

#### Docker: MySQL and all backend services

With Docker Desktop running and `DB_PASSWORD` and `JWT_SECRET` set in `.env`:

```bash
./run-all.sh
```

This builds the eleven backend applications, starts a private Nacos registry,
Redis, and MySQL, and waits for their health checks. The gateway is at
`http://localhost:8080`; individual services use ports 8081–8090. The Docker
MySQL server is available on `127.0.0.1:3307` (set `MYSQL_PORT` in `.env` to
change that host port). Ports 8080–8090 must be free.

The stack uses `DB_PASSWORD` for its MySQL root account and creates a separate
database for each service. It overrides `DB_URL`, `DB_USER`, and `NACOS_ADDR`
for containers; it does not connect to your existing host databases or Nacos.
MySQL data persists in the Compose `mysql-data` volume. Changing `DB_PASSWORD`
after the volume is initialized does not change the existing MySQL password;
update that account separately. Do not remove the volume unless you intend to
delete the Docker database data.

```bash
docker compose --env-file .env ps
docker compose --env-file .env logs -f
docker compose --env-file .env down
```

This is a local development configuration, not a production deployment.
Running the entire stack alongside other containers requires several gigabytes
of Docker memory; increase Docker Desktop's memory allocation if services fail
to start or are killed.

#### Option A: Using the run script (easiest)
```bash
./run-service.sh user-service
./run-service.sh shipment-service
# ... etc
```

#### Option B: Manual with environment variables
```bash
# Load .env into shell session
export $(cat .env | xargs)

# Start the service
java -jar DEE-Go/user-service/target/user-service-*.jar
```

#### Option C: Build and run all services
```bash
# Build everything
cd DEE-Go
./mvnw -DskipTests clean package

# Start Nacos (if using service discovery)
docker compose -f docker-compose.nacos.yml up -d

# Start individual services with .env loaded
export $(cat ../.env | xargs) && java -jar user-service/target/user-service-*.jar
```

---

## Environment Variables Reference

### `.env.example` → `.env`

**`.env.example`** is committed to git and shows ALL available variables.

**`.env`** is YOUR LOCAL configuration:
- Created from `.env.example`
- Added to `.gitignore` — never committed
- Contains your actual secrets and passwords

### How It Works

1. **Spring Boot loads variables in this order:**
   - System environment variables (e.g., `export DB_PASSWORD=...`)
   - Variables from `.env` file (if `DotEnvConfig` is loaded)
   - Fallback defaults in `application.properties` (e.g., `${DB_PASSWORD:root}`)

2. **Example in `application.properties`:**
   ```properties
   spring.datasource.username=${DB_USER:root}
   spring.datasource.password=${DB_PASSWORD:deego_dev}
   spring.cloud.nacos.discovery.server-addr=${NACOS_ADDR:127.0.0.1:8848}
   ```
   
   This means:
   - If `DB_USER` env var is set → use it
   - Otherwise → use fallback `root`

---

## For Collaborators

### New Team Member Setup

1. Clone the repository:
   ```bash
   git clone ...
   cd ME
   ```

2. Run setup:
   ```bash
   ./setup.sh
   ```

3. The script will prompt you to edit `.env`:
   ```bash
   nano .env
   ```

4. Ask your team for:
   - Local MySQL credentials (usually `root:root` for dev)
   - JWT secret (or generate a new one for local testing)
   - Nacos server address (or use default `127.0.0.1:8848`)

5. Start a service:
   ```bash
   ./run-service.sh user-service
   ```

---

## For Production / Deployment

**Never use `.env` files in production.**

Instead, set environment variables directly:

### Docker
```bash
docker run \
  -e DB_PASSWORD=production_password \
  -e JWT_SECRET=production_jwt_key \
  -e NACOS_ADDR=nacos.prod.internal:8848 \
  my-service:latest
```

### Docker Compose
```yaml
services:
  user-service:
    environment:
      DB_PASSWORD: ${DB_PASSWORD}
      JWT_SECRET: ${JWT_SECRET}
      NACOS_ADDR: nacos:8848
```

Then run:
```bash
export DB_PASSWORD=production_password
export JWT_SECRET=production_jwt_key
docker compose up
```

### Kubernetes
```yaml
apiVersion: v1
kind: Secret
metadata:
  name: deego-secrets
type: Opaque
stringData:
  DB_PASSWORD: production_password
  JWT_SECRET: production_jwt_key
---
apiVersion: v1
kind: Pod
metadata:
  name: user-service
spec:
  containers:
  - name: user-service
    env:
    - name: DB_PASSWORD
      valueFrom:
        secretKeyRef:
          name: deego-secrets
          key: DB_PASSWORD
    - name: JWT_SECRET
      valueFrom:
        secretKeyRef:
          name: deego-secrets
          key: JWT_SECRET
```

### Cloud Platforms
- **AWS**: Use AWS Secrets Manager or Parameter Store
- **Azure**: Use Azure Key Vault
- **GCP**: Use Google Secret Manager
- **Heroku**: Use `heroku config:set` or the dashboard

---

## Security Best Practices

✅ **DO:**
- Use strong, unique passwords for each environment
- Rotate secrets regularly in production
- Use different secrets for dev/staging/prod
- Store production secrets in a secure vault (not .env files)
- Regenerate JWT secrets if compromised

❌ **DON'T:**
- Commit `.env` files to git
- Use the same secrets in dev and production
- Share `.env` files via email or Slack
- Hardcode secrets in source code
- Use default passwords in production

---

## Troubleshooting

### "❌ .env file not found"
```bash
# Solution: Create it from template
cp .env.example .env
nano .env
./setup.sh
```

### "❌ Missing required variables: DB_PASSWORD"
```bash
# Solution: Edit .env and set the variable
nano .env

# Then verify:
./setup.sh
```

### Service can't connect to MySQL
```bash
# Check DB_URL is correct:
grep DB_URL .env

# Make sure MySQL is running:
docker ps | grep mysql

# Or start MySQL:
docker compose up -d mysql
```

### Service can't connect to Nacos
```bash
# Check NACOS_ADDR is correct:
grep NACOS_ADDR .env

# Start Nacos:
docker compose -f DEE-Go/docker-compose.nacos.yml up -d

# Check health:
curl http://127.0.0.1:8848/nacos/v1/ns/health/readiness
```

### JWT authentication fails
```bash
# Check all services use the SAME JWT_SECRET:
echo $JWT_SECRET

# They should all show the same value from .env
# If you change it, restart all services
./run-service.sh user-service    # Restarts with new secret
./run-service.sh api-gateway     # Restarts with new secret
```

---

## Migration Path: Hardcoded Defaults → Proper Secrets Management

**Before (❌ Not secure):**
```properties
spring.datasource.password=deego_dev
deego.jwt.secret=oYD4fKEQBqrqRq3ReyJC4PhCAQkZErl04IcK06MYzwE=
```

**After (✅ Secure):**
```properties
spring.datasource.password=${DB_PASSWORD:deego_dev}
deego.jwt.secret=${JWT_SECRET:oYD4fKEQBqrqRq3ReyJC4PhCAQkZErl04IcK06MYzwE=}
```

The fallback values are ONLY for development. In any other environment, explicitly set env vars.

---

## Questions?

- **For setup issues**: Run `./setup.sh` again and check output
- **For collaborators**: Point them to this document
- **For production**: Use managed secrets (AWS Secrets Manager, Azure Key Vault, etc.)
