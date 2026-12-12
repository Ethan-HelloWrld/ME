package com.deego.user.security;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@Component
public class TurnstileCheck {

    private static final Logger log = LoggerFactory.getLogger(TurnstileCheck.class);

    private final String secret;
    private final RestClient http;

    public TurnstileCheck(
            @Value("${deego.turnstile.secret:}") String secret,
            RestClient.Builder restClientBuilder) {
        this.secret = secret == null ? "" : secret.trim();
        this.http = restClientBuilder.build();
    }

    public void check(String token) {
        if (secret.isEmpty()) {
            return;
        }
        if (token == null || token.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Turnstile check failed");
        }
        try {
            String body = "secret=" + encode(secret) + "&response=" + encode(token.trim());
            Map<String, Object> result = http.post()
                    .uri("https://challenges.cloudflare.com/turnstile/v0/siteverify")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(body)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {
                    });
            if (result == null || !Boolean.TRUE.equals(result.get("success"))) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Turnstile check failed");
            }
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (RuntimeException ex) {
            log.warn("Turnstile did not answer: {}", ex.toString());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Turnstile check failed");
        }
    }

    private static String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }
}
