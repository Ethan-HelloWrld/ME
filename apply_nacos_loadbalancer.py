#!/usr/bin/env python3
"""
Apply Spring Cloud LoadBalancer + Nacos discovery across DEE-Go services.
Run from Terminal (has Desktop access):

  cd ~/Desktop/ME
  python3 apply_nacos_loadbalancer.py
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent / "DEE-Go"

SERVICES = [
    "api-gateway",
    "user-service",
    "shipment-service",
    "tracking-service",
    "warehouse-service",
    "fleet-service",
    "routing-service",
    "notification-service",
    "ai-agent-service",
    "analytics-service",
    "simulation-service",
]

FEIGN_SERVICES = {
    "shipment-service",
    "tracking-service",
    "warehouse-service",
    "fleet-service",
    "routing-service",
    "notification-service",
    "ai-agent-service",
    "analytics-service",
    "simulation-service",
}

PORTS = {
    "api-gateway": 8080,
    "user-service": 8081,
    "shipment-service": 8082,
    "tracking-service": 8083,
    "warehouse-service": 8084,
    "fleet-service": 8085,
    "routing-service": 8086,
    "notification-service": 8087,
    "ai-agent-service": 8088,
    "analytics-service": 8089,
    "simulation-service": 8090,
}

DB_NAMES = {
    "user-service": "user_db",
    "shipment-service": "shipment_db",
    "tracking-service": "tracking_db",
    "warehouse-service": "warehouse_db",
    "fleet-service": "fleet_db",
    "routing-service": "routing_db",
    "notification-service": "notification_db",
    "ai-agent-service": "ai_agent_db",
    "analytics-service": "analytics_db",
    "simulation-service": "simulation_db",
}

NACOS_DEP = """
		<!-- Nacos service discovery -->
		<dependency>
			<groupId>com.alibaba.cloud</groupId>
			<artifactId>spring-cloud-starter-alibaba-nacos-discovery</artifactId>
		</dependency>
		<!-- Client-side load balancing (lb:// and Feign) -->
		<dependency>
			<groupId>org.springframework.cloud</groupId>
			<artifactId>spring-cloud-starter-loadbalancer</artifactId>
		</dependency>
"""

DEP_MGMT = """
	<properties>
		<java.version>17</java.version>
		<spring-cloud.version>2023.0.3</spring-cloud.version>
		<spring-cloud-alibaba.version>2023.0.1.2</spring-cloud-alibaba.version>
	</properties>

	<dependencyManagement>
		<dependencies>
			<dependency>
				<groupId>org.springframework.cloud</groupId>
				<artifactId>spring-cloud-dependencies</artifactId>
				<version>${spring-cloud.version}</version>
				<type>pom</type>
				<scope>import</scope>
			</dependency>
			<dependency>
				<groupId>com.alibaba.cloud</groupId>
				<artifactId>spring-cloud-alibaba-dependencies</artifactId>
				<version>${spring-cloud-alibaba.version}</version>
				<type>pom</type>
				<scope>import</scope>
			</dependency>
		</dependencies>
	</dependencyManagement>
"""

GATEWAY_YML = """server:
  port: 8080

spring:
  application:
    name: api-gateway
  cloud:
    nacos:
      discovery:
        server-addr: 127.0.0.1:8848
        username: nacos
        password: nacos
    gateway:
      discovery:
        locator:
          enabled: false
      routes:
        - id: user-service
          uri: lb://user-service
          predicates:
            - Path=/api/users/**
          filters:
            - StripPrefix=1
        - id: shipment-service
          uri: lb://shipment-service
          predicates:
            - Path=/api/shipments/**
          filters:
            - StripPrefix=1
        - id: tracking-service
          uri: lb://tracking-service
          predicates:
            - Path=/api/tracking/**
          filters:
            - StripPrefix=1
        - id: warehouse-service
          uri: lb://warehouse-service
          predicates:
            - Path=/api/warehouse/**
          filters:
            - StripPrefix=1
        - id: fleet-service
          uri: lb://fleet-service
          predicates:
            - Path=/api/fleet/**
          filters:
            - StripPrefix=1
        - id: routing-service
          uri: lb://routing-service
          predicates:
            - Path=/api/routing/**
          filters:
            - StripPrefix=1
        - id: notification-service
          uri: lb://notification-service
          predicates:
            - Path=/api/notifications/**
          filters:
            - StripPrefix=1
        - id: ai-agent-service
          uri: lb://ai-agent-service
          predicates:
            - Path=/api/ai/**
          filters:
            - StripPrefix=1
        - id: analytics-service
          uri: lb://analytics-service
          predicates:
            - Path=/api/analytics/**
          filters:
            - StripPrefix=1
        - id: simulation-service
          uri: lb://simulation-service
          predicates:
            - Path=/api/simulation/**
          filters:
            - StripPrefix=1
"""

DOCKER_COMPOSE = """services:
  nacos:
    image: nacos/nacos-server:v2.3.2
    container_name: deego-nacos
    environment:
      MODE: standalone
      NACOS_AUTH_ENABLE: "false"
      JVM_XMS: 256m
      JVM_XMX: 256m
    ports:
      - "8848:8848"
      - "9848:9848"
    # If registration fails with auth errors, keep NACOS_AUTH_ENABLE=false
    # and remove username/password from application configs.
"""


def ensure_properties(java_version_block_present: bool, text: str) -> str:
    if "<dependencyManagement>" in text and "spring-cloud-dependencies" in text:
        # Still ensure Alibaba BOM if missing
        if "spring-cloud-alibaba-dependencies" not in text:
            text = text.replace(
                "</dependencies>\n\t</dependencyManagement>",
                """\t\t<dependency>
\t\t\t<groupId>com.alibaba.cloud</groupId>
\t\t\t<artifactId>spring-cloud-alibaba-dependencies</artifactId>
\t\t\t<version>${spring-cloud-alibaba.version}</version>
\t\t\t<type>pom</type>
\t\t\t<scope>import</scope>
\t\t</dependency>
\t\t</dependencies>
\t</dependencyManagement>""",
                1,
            )
            if "<spring-cloud-alibaba.version>" not in text:
                text = text.replace(
                    "</properties>",
                    "\t\t<spring-cloud-alibaba.version>2023.0.1.2</spring-cloud-alibaba.version>\n\t</properties>",
                    1,
                )
        return text

    # Insert after </parent>
    if "</parent>" not in text:
        raise RuntimeError("Could not find </parent> in pom.xml")

    # If <properties> already exists with only java.version, merge carefully
    if re.search(r"<properties>.*</properties>", text, re.S) and "spring-cloud.version" not in text:
        text = re.sub(
            r"(<properties>\s*)",
            r"\1\t\t<spring-cloud.version>2023.0.3</spring-cloud.version>\n"
            r"\t\t<spring-cloud-alibaba.version>2023.0.1.2</spring-cloud-alibaba.version>\n",
            text,
            count=1,
            flags=re.S,
        )
        # Insert dependencyManagement before <dependencies>
        text = text.replace(
            "<dependencies>",
            """<dependencyManagement>
\t\t<dependencies>
\t\t\t<dependency>
\t\t\t\t<groupId>org.springframework.cloud</groupId>
\t\t\t\t<artifactId>spring-cloud-dependencies</artifactId>
\t\t\t\t<version>${spring-cloud.version}</version>
\t\t\t\t<type>pom</type>
\t\t\t\t<scope>import</scope>
\t\t\t</dependency>
\t\t\t<dependency>
\t\t\t\t<groupId>com.alibaba.cloud</groupId>
\t\t\t\t<artifactId>spring-cloud-alibaba-dependencies</artifactId>
\t\t\t\t<version>${spring-cloud-alibaba.version}</version>
\t\t\t\t<type>pom</type>
\t\t\t\t<scope>import</scope>
\t\t\t</dependency>
\t\t</dependencies>
\t</dependencyManagement>

\t<dependencies>""",
            1,
        )
        return text

    return text.replace("</parent>", "</parent>\n" + DEP_MGMT, 1)


def patch_pom(service: str, pom: Path) -> None:
    text = pom.read_text(encoding="utf-8")
    original = text

    text = ensure_properties(True, text)

    if "spring-cloud-starter-alibaba-nacos-discovery" not in text:
        text = text.replace("<dependencies>", "<dependencies>\n" + NACOS_DEP, 1)

    if "spring-cloud-starter-loadbalancer" not in text:
        # NACOS_DEP already includes loadbalancer when we insert the block;
        # if nacos was already present without loadbalancer, add it.
        if "spring-cloud-starter-alibaba-nacos-discovery" in text and "spring-cloud-starter-loadbalancer" not in text:
            text = text.replace(
                "</dependency>\n",
                "</dependency>\n"
                "\t\t<dependency>\n"
                "\t\t\t<groupId>org.springframework.cloud</groupId>\n"
                "\t\t\t<artifactId>spring-cloud-starter-loadbalancer</artifactId>\n"
                "\t\t</dependency>\n",
                1,
            )

    # Gateway: strip Flyway / MySQL if present
    if service == "api-gateway":
        text = re.sub(
            r"\s*<dependency>\s*<groupId>org\.flywaydb</groupId>\s*<artifactId>flyway-core</artifactId>\s*</dependency>",
            "",
            text,
            flags=re.S,
        )
        text = re.sub(
            r"\s*<dependency>\s*<groupId>org\.flywaydb</groupId>\s*<artifactId>flyway-mysql</artifactId>\s*</dependency>",
            "",
            text,
            flags=re.S,
        )
        text = re.sub(
            r"\s*<dependency>\s*<groupId>com\.mysql</groupId>\s*<artifactId>mysql-connector-j</artifactId>\s*.*?</dependency>",
            "",
            text,
            flags=re.S,
        )

    if text != original:
        pom.write_text(text, encoding="utf-8")
        print(f"  patched pom.xml")
    else:
        print(f"  pom.xml already ok")


def patch_application_java(service: str, src_root: Path) -> None:
    apps = list(src_root.rglob("*Application.java"))
    if not apps:
        print("  WARNING: no *Application.java found")
        return
    for app in apps:
        text = app.read_text(encoding="utf-8")
        original = text
        if "EnableDiscoveryClient" not in text:
            text = text.replace(
                "import org.springframework.boot.autoconfigure.SpringBootApplication;",
                "import org.springframework.boot.autoconfigure.SpringBootApplication;\n"
                "import org.springframework.cloud.client.discovery.EnableDiscoveryClient;",
            )
            text = text.replace(
                "@SpringBootApplication",
                "@SpringBootApplication\n@EnableDiscoveryClient",
            )
        if service in FEIGN_SERVICES and "EnableFeignClients" not in text:
            if "import org.springframework.cloud.openfeign.EnableFeignClients;" not in text:
                text = text.replace(
                    "import org.springframework.cloud.client.discovery.EnableDiscoveryClient;",
                    "import org.springframework.cloud.client.discovery.EnableDiscoveryClient;\n"
                    "import org.springframework.cloud.openfeign.EnableFeignClients;",
                )
            if "@EnableFeignClients" not in text:
                text = text.replace(
                    "@EnableDiscoveryClient",
                    "@EnableDiscoveryClient\n@EnableFeignClients",
                )
        if text != original:
            app.write_text(text, encoding="utf-8")
            print(f"  patched {app.relative_to(src_root)}")
        else:
            print(f"  {app.name} already ok")


def upsert_props(path: Path, updates: dict[str, str]) -> None:
    lines: list[str] = []
    if path.exists():
        lines = path.read_text(encoding="utf-8").splitlines()

    keys_done = set()
    out: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            out.append(line)
            continue
        key = stripped.split("=", 1)[0].strip()
        if key in updates:
            out.append(f"{key}={updates[key]}")
            keys_done.add(key)
        else:
            out.append(line)

    for key, value in updates.items():
        if key not in keys_done:
            out.append(f"{key}={value}")

    path.write_text("\n".join(out).rstrip() + "\n", encoding="utf-8")


def patch_service_config(service: str, resources: Path) -> None:
    resources.mkdir(parents=True, exist_ok=True)

    if service == "api-gateway":
        yml = resources / "application.yml"
        yml.write_text(GATEWAY_YML, encoding="utf-8")
        props = resources / "application.properties"
        if props.exists():
            # Avoid conflicting with yml for gateway routes
            backup = resources / "application.properties.bak"
            props.rename(backup)
            print(f"  wrote application.yml; renamed application.properties -> application.properties.bak")
        else:
            print("  wrote application.yml")
        return

    props = resources / "application.properties"
    updates = {
        "server.port": str(PORTS[service]),
        "spring.application.name": service,
        "spring.cloud.nacos.discovery.server-addr": "127.0.0.1:8848",
        "spring.cloud.nacos.discovery.username": "nacos",
        "spring.cloud.nacos.discovery.password": "nacos",
    }
    if service in DB_NAMES:
        db = DB_NAMES[service]
        updates.update(
            {
                "spring.datasource.url": (
                    f"jdbc:mysql://localhost:3306/{db}"
                    "?createDatabaseIfNotExist=true&useSSL=false"
                    "&allowPublicKeyRetrieval=true&serverTimezone=UTC"
                ),
                "spring.datasource.username": "root",
                "spring.datasource.password": "root",
                "spring.datasource.driver-class-name": "com.mysql.cj.jdbc.Driver",
                "spring.flyway.enabled": "true",
                "spring.flyway.locations": "classpath:db/migration",
            }
        )
    upsert_props(props, updates)
    print(f"  updated application.properties")


def main() -> None:
    if not ROOT.is_dir():
        raise SystemExit(f"DEE-Go folder not found at {ROOT}")

    print(f"Patching services under {ROOT}\n")
    for service in SERVICES:
        svc = ROOT / service
        if not svc.is_dir():
            print(f"- SKIP missing {service}")
            continue
        print(f"- {service}")
        pom = svc / "pom.xml"
        if pom.exists():
            patch_pom(service, pom)
        else:
            print("  WARNING: no pom.xml")
        src = svc / "src" / "main" / "java"
        if src.exists():
            patch_application_java(service, src)
        resources = svc / "src" / "main" / "resources"
        patch_service_config(service, resources)

    compose = ROOT / "docker-compose.nacos.yml"
    compose.write_text(DOCKER_COMPOSE, encoding="utf-8")
    print(f"\nWrote {compose}")
    print(
        "\nNext:\n"
        "  docker compose -f DEE-Go/docker-compose.nacos.yml up -d\n"
        "  # then start any service; check http://127.0.0.1:8848/nacos\n"
        "If MySQL user/password is not root/root, edit application.properties.\n"
        "If Nacos auth is off and login fails, remove username/password lines.\n"
    )


if __name__ == "__main__":
    main()
