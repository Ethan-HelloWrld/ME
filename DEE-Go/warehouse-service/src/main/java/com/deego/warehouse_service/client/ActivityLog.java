package com.deego.warehouse_service.client;

import java.util.HashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
public class ActivityLog {

    private static final Logger log = LoggerFactory.getLogger(ActivityLog.class);

    private final RestClient http;
    private final String userUrl;

    public ActivityLog(RestClient.Builder restClientBuilder,
            @Value("${user.service-url:http://localhost:8081}") String userUrl) {
        this.http = restClientBuilder.build();
        this.userUrl = userUrl;
    }

    public void record(Long organizationId, Long branchId, Long actorUserId, String teamRole,
            String action, String targetType, String targetId, String detail) {
        try {
            Map<String, Object> body = new HashMap<>();
            if (organizationId != null) {
                body.put("organizationId", organizationId);
            }
            if (branchId != null) {
                body.put("branchId", branchId);
            }
            if (actorUserId != null) {
                body.put("actorUserId", actorUserId);
            }
            if (teamRole != null && !teamRole.isBlank()) {
                body.put("teamRole", teamRole);
            }
            body.put("action", action);
            body.put("targetType", targetType);
            if (targetId != null) {
                body.put("targetId", targetId);
            }
            if (detail != null) {
                body.put("detail", detail);
            }
            http.post()
                    .uri(userUrl + "/auth/activity")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RuntimeException ex) {
            log.warn("Activity was not recorded for {}: {}", action, ex.toString());
        }
    }
}
