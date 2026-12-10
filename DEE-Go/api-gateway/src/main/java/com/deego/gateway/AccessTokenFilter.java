package com.deego.gateway;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

@Component
public class AccessTokenFilter implements GlobalFilter, Ordered {

    static final String ROLE_HEADER = "X-Deego-Role";
    static final String ORG_HEADER = "X-Deego-Organization-Id";

    private final SecretKey key;

    public AccessTokenFilter(@Value("${deego.jwt.secret}") String secret) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String path = exchange.getRequest().getURI().getPath();
        if (open(path) || HttpMethod.OPTIONS.equals(exchange.getRequest().getMethod())) {
            return chain.filter(exchange);
        }
        String header = exchange.getRequest().getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (header == null || !header.startsWith("Bearer ")) {
            return reject(exchange, HttpStatus.UNAUTHORIZED);
        }
        String token = header.substring("Bearer ".length()).trim();
        Claims claims = claims(token);
        if (claims == null) {
            return reject(exchange, HttpStatus.UNAUTHORIZED);
        }
        String role = role(claims);
        if (!allowed(exchange.getRequest().getMethod(), path, role)) {
            return reject(exchange, HttpStatus.FORBIDDEN);
        }
        return chain.filter(stamp(exchange, role, organizationId(claims)));
    }

    private boolean open(String path) {
        return !path.startsWith("/api/")
                || "/api/auth".equals(path)
                || path.startsWith("/api/auth/");
    }

    private boolean allowed(HttpMethod method, String path, String role) {
        if (HttpMethod.POST.equals(method) && "/api/fleet/shifts".equals(path)) {
            return "COURIER".equals(role) || "MANAGER".equals(role);
        }
        if (managerPlan(method, path) || managerWrite(method, path)) {
            return "MANAGER".equals(role);
        }
        return true;
    }

    private boolean managerWrite(HttpMethod method, String path) {
        if (!HttpMethod.POST.equals(method)) {
            return false;
        }
        return path.equals("/api/warehouse") || path.startsWith("/api/warehouse/")
                || path.equals("/api/routes") || path.startsWith("/api/routes/")
                || path.equals("/api/webhooks") || path.startsWith("/api/webhooks/")
                || path.equals("/api/notifications") || path.startsWith("/api/notifications/")
                || path.equals("/api/simulations") || path.startsWith("/api/simulations/")
                || path.equals("/api/analytics/days") || path.startsWith("/api/analytics/days/");
    }

    private boolean managerPlan(HttpMethod method, String path) {
        return HttpMethod.POST.equals(method)
                && path.startsWith("/api/ai/plans/")
                && (path.endsWith("/approve") || path.endsWith("/reject") || path.endsWith("/apply"));
    }

    private Claims claims(String token) {
        if (token.isEmpty()) {
            return null;
        }
        try {
            return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
        } catch (JwtException | IllegalArgumentException ex) {
            return null;
        }
    }

    private String role(Claims claims) {
        String role = claims.get("role", String.class);
        if (role == null || role.isBlank()) {
            return "";
        }
        return role.trim().toUpperCase(Locale.ROOT);
    }

    private Long organizationId(Claims claims) {
        Object raw = claims.get("orgId");
        if (raw instanceof Number number && number.longValue() > 0) {
            return number.longValue();
        }
        return null;
    }

    private ServerWebExchange stamp(ServerWebExchange exchange, String role, Long organizationId) {
        ServerHttpRequest request = exchange.getRequest().mutate()
                .headers(headers -> {
                    headers.remove(ROLE_HEADER);
                    headers.remove(ORG_HEADER);
                    if (!role.isEmpty()) {
                        headers.set(ROLE_HEADER, role);
                    }
                    if (organizationId != null) {
                        headers.set(ORG_HEADER, Long.toString(organizationId));
                    }
                })
                .build();
        return exchange.mutate().request(request).build();
    }

    private Mono<Void> reject(ServerWebExchange exchange, HttpStatus status) {
        String error = status == HttpStatus.FORBIDDEN ? "Forbidden" : "Unauthorized";
        byte[] body = ("{\"error\":\"" + error + "\"}").getBytes(StandardCharsets.UTF_8);
        exchange.getResponse().setStatusCode(status);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_JSON);
        DataBuffer buffer = exchange.getResponse().bufferFactory().wrap(body);
        return exchange.getResponse().writeWith(Mono.just(buffer));
    }

    @Override
    public int getOrder() {
        return -100;
    }
}
