package com.deego.gateway;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import io.netty.channel.ChannelOption;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Locale;
import javax.crypto.SecretKey;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;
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
    static final String BRANCH_HEADER = "X-Deego-Branch-Id";
    static final String TEAM_HEADER = "X-Deego-Team-Role";
    static final String USER_HEADER = "X-Deego-User-Id";

    private final SecretKey key;
    private final WebClient userService;

    public AccessTokenFilter(
            @Value("${deego.jwt.secret}") String secret,
            @Value("${deego.user-service-url}") String userServiceUrl) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        HttpClient http = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 3000)
                .responseTimeout(Duration.ofSeconds(3));
        this.userService = WebClient.builder()
                .baseUrl(userServiceUrl)
                .clientConnector(new ReactorClientHttpConnector(http))
                .build();
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        String path = exchange.getRequest().getURI().getPath();
        if (HttpMethod.POST.equals(exchange.getRequest().getMethod()) && "/api/auth/activity".equals(path)) {
            return reject(exchange, HttpStatus.FORBIDDEN);
        }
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
        Long orgId = organizationId(claims);
        Long branchId = branchId(claims);
        String teamRole = teamRole(claims);
        Long userId = userId(claims);
        if (path.startsWith("/api/ai/plans")
                && (orgId == null || branchId == null || teamRole == null)) {
            return reject(exchange, HttpStatus.FORBIDDEN);
        }
        String jti = claims.getId();
        if (jti == null || jti.isBlank()) {
            return chain.filter(stamp(exchange, role, orgId, branchId, teamRole, userId));
        }
        return userService.get()
                .uri("/auth/sessions/{jti}", jti)
                .exchangeToMono(response -> response.releaseBody().then(Mono.defer(() -> {
                    int status = response.statusCode().value();
                    if (status == 204) {
                        return chain.filter(stamp(exchange, role, orgId, branchId, teamRole, userId));
                    }
                    if (status == 401) {
                        return reject(exchange, HttpStatus.UNAUTHORIZED);
                    }
                    return reject(exchange, HttpStatus.SERVICE_UNAVAILABLE);
                })))
                .onErrorResume(ex -> reject(exchange, HttpStatus.SERVICE_UNAVAILABLE));
    }

    private boolean open(String path) {
        if (path.startsWith("/partner/") || path.startsWith("/labels/")) {
            return false;
        }
        return !path.startsWith("/api/")
                || "/api/auth".equals(path)
                || path.startsWith("/api/auth/");
    }

    private boolean allowed(HttpMethod method, String path, String role) {
        // Applying a recovery proposal changes live operations: staff may prepare,
        // but only a manager may authorize the change.
        if (HttpMethod.POST.equals(method) && path.matches("/api/routes/proposals/[^/]+/apply")) {
            return "MANAGER".equals(role);
        }
        if (HttpMethod.POST.equals(method) && "/api/fleet/couriers/relocate".equals(path)) {
            return false;
        }
        if (HttpMethod.POST.equals(method) && "/api/fleet/shifts".equals(path)) {
            return "COURIER".equals(role) || "MANAGER".equals(role);
        }
        if (HttpMethod.POST.equals(method)
                && (path.equals("/api/routes") || path.startsWith("/api/routes/")
                        || path.equals("/api/warehouse") || path.startsWith("/api/warehouse/"))) {
            return "MANAGER".equals(role) || "STAFF".equals(role);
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
        return path.equals("/api/webhooks") || path.startsWith("/api/webhooks/")
                || path.equals("/api/notifications") || path.startsWith("/api/notifications/")
                || path.equals("/api/simulations") || path.startsWith("/api/simulations/")
                || path.equals("/api/analytics/days") || path.startsWith("/api/analytics/days/");
    }

    private boolean managerPlan(HttpMethod method, String path) {
        return HttpMethod.POST.equals(method)
                && path.startsWith("/api/ai/plans/")
                && (path.endsWith("/approve") || path.endsWith("/reject") || path.endsWith("/apply")
                        || path.endsWith("/revise") || path.endsWith("/finish"));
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
        return positive(claims.get("orgId"));
    }

    private Long branchId(Claims claims) {
        return positive(claims.get("branchId"));
    }

    private Long positive(Object raw) {
        if (raw instanceof Number number && number.longValue() > 0) {
            return number.longValue();
        }
        return null;
    }

    private Long userId(Claims claims) {
        String subject = claims.getSubject();
        if (subject == null || subject.isBlank()) {
            return null;
        }
        try {
            long id = Long.parseLong(subject.trim());
            return id > 0 ? id : null;
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private String teamRole(Claims claims) {
        String role = claims.get("teamRole", String.class);
        if (role == null || role.isBlank()) {
            return null;
        }
        return role.trim().toUpperCase(Locale.ROOT);
    }

    private ServerWebExchange stamp(ServerWebExchange exchange, String role, Long organizationId, Long branchId,
            String teamRole, Long userId) {
        ServerHttpRequest request = exchange.getRequest().mutate()
                .headers(headers -> {
                    headers.remove(ROLE_HEADER);
                    headers.remove(ORG_HEADER);
                    headers.remove(BRANCH_HEADER);
                    headers.remove(TEAM_HEADER);
                    headers.remove(USER_HEADER);
                    if (!role.isEmpty()) {
                        headers.set(ROLE_HEADER, role);
                    }
                    if (organizationId != null) {
                        headers.set(ORG_HEADER, Long.toString(organizationId));
                    }
                    if (branchId != null) {
                        headers.set(BRANCH_HEADER, Long.toString(branchId));
                    }
                    if (teamRole != null) {
                        headers.set(TEAM_HEADER, teamRole);
                    }
                    if (userId != null) {
                        headers.set(USER_HEADER, Long.toString(userId));
                    }
                })
                .build();
        return exchange.mutate().request(request).build();
    }

    private Mono<Void> reject(ServerWebExchange exchange, HttpStatus status) {
        String error = switch (status) {
            case FORBIDDEN -> "Forbidden";
            case SERVICE_UNAVAILABLE -> "Unavailable";
            default -> "Unauthorized";
        };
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
