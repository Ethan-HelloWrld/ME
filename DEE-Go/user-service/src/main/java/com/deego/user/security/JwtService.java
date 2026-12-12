package com.deego.user.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Date;
import java.util.Map;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private final SecretKey key;
    private final long expireMinutes;

    public JwtService(
            @Value("${deego.jwt.secret}") String secret,
            @Value("${deego.jwt.expire-minutes}") long expireMinutes) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expireMinutes = expireMinutes;
    }

    public IssuedToken createToken(Long userId, String email, String role, Long orgId, String plan,
            Long branchId, String teamRole) {
        Instant now = Instant.now();
        Instant exp = now.plusSeconds(expireMinutes * 60);
        String jti = UUID.randomUUID().toString();
        String token = Jwts.builder()
                .claims(Map.of(
                        "email", email,
                        "role", role,
                        "orgId", orgId == null ? -1L : orgId,
                        "plan", plan == null ? "" : plan,
                        "branchId", branchId == null ? -1L : branchId,
                        "teamRole", teamRole == null ? "" : teamRole))
                .id(jti)
                .subject(String.valueOf(userId))
                .issuedAt(Date.from(now))
                .expiration(Date.from(exp))
                .signWith(key)
                .compact();
        return new IssuedToken(token, jti, LocalDateTime.ofInstant(exp, ZoneId.systemDefault()));
    }

    public Claims parse(String token) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}