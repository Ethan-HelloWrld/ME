package com.deego.user.security;

import java.time.LocalDateTime;

public class IssuedToken {

    private final String token;
    private final String jti;
    private final LocalDateTime expiresAt;

    public IssuedToken(String token, String jti, LocalDateTime expiresAt) {
        this.token = token;
        this.jti = jti;
        this.expiresAt = expiresAt;
    }

    public String getToken() {
        return token;
    }

    public String getJti() {
        return jti;
    }

    public LocalDateTime getExpiresAt() {
        return expiresAt;
    }
}
