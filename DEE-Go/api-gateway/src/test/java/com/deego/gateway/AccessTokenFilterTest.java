package com.deego.gateway;

import static org.junit.jupiter.api.Assertions.*;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import reactor.core.publisher.Mono;

class AccessTokenFilterTest {
    private final String secret = "synthetic-unit-test-key-32-bytes-only";
    private final AccessTokenFilter filter = new AccessTokenFilter(secret, "http://127.0.0.1:1");

    private String token(String role, boolean scope) {
        var builder = Jwts.builder().subject("1").claim("role", role);
        if (scope) builder.claim("orgId", 1).claim("branchId", 1).claim("teamRole", role);
        return builder.signWith(Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8))).compact();
    }

    private void denied(String path, String token, HttpStatus expected) {
        var request = MockServerHttpRequest.post(path);
        if (token != null) request.header("Authorization", "Bearer " + token);
        var exchange = MockServerWebExchange.from(request);
        AtomicBoolean forwarded = new AtomicBoolean();
        filter.filter(exchange, ignored -> { forwarded.set(true); return Mono.empty(); }).block();
        assertEquals(expected, exchange.getResponse().getStatusCode());
        assertFalse(forwarded.get());
    }

    @Test void rejectsMissingAndInvalidTokens() {
        denied("/api/shipments", null, HttpStatus.UNAUTHORIZED);
        denied("/api/shipments", "invalid", HttpStatus.UNAUTHORIZED);
    }

    @Test void staffCannotApplyRecoveryProposalOrApprovePlan() {
        denied("/api/routes/proposals/4/apply", token("STAFF", true), HttpStatus.FORBIDDEN);
        denied("/api/ai/plans/4/approve", token("COURIER", true), HttpStatus.FORBIDDEN);
    }

    @Test void unscopedManagerCannotUsePlanEndpoints() {
        denied("/api/ai/plans/4/approve", token("MANAGER", false), HttpStatus.FORBIDDEN);
    }
}
