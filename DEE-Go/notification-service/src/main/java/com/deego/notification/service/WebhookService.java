package com.deego.notification.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.notification.domain.WebhookDelivery;
import com.deego.notification.domain.WebhookEndpoint;
import com.deego.notification.dto.QueueWebhookRequest;
import com.deego.notification.dto.RegisterWebhookRequest;
import com.deego.notification.dto.WebhookDeliveryResponse;
import com.deego.notification.dto.WebhookResponse;
import com.deego.notification.mapper.WebhookDeliveryMapper;
import com.deego.notification.mapper.WebhookEndpointMapper;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Service
public class WebhookService {

    private final WebhookEndpointMapper endpointMapper;
    private final WebhookDeliveryMapper deliveryMapper;
    private final RestClient http;

    public WebhookService(WebhookEndpointMapper endpointMapper,
                          WebhookDeliveryMapper deliveryMapper,
                          RestClient.Builder restClientBuilder) {
        this.endpointMapper = endpointMapper;
        this.deliveryMapper = deliveryMapper;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(3));
        factory.setReadTimeout(Duration.ofSeconds(3));
        this.http = restClientBuilder.requestFactory(factory).build();
    }

    @Transactional
    public WebhookResponse register(RegisterWebhookRequest request) {
        String url = request.getUrl().trim();
        if (!url.startsWith("https://") && !url.startsWith("http://")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Webhook url must start with http:// or https://");
        }
        String eventTypes = cleanEventTypes(request.getEventTypes());
        WebhookEndpoint existing = endpointMapper.selectOne(
                new LambdaQueryWrapper<WebhookEndpoint>()
                        .eq(WebhookEndpoint::getOrganizationId, request.getOrganizationId())
                        .eq(WebhookEndpoint::getUrl, url)
                        .last("LIMIT 1"));
        if (existing != null) {
            return toResponse(existing);
        }
        WebhookEndpoint endpoint = new WebhookEndpoint();
        endpoint.setOrganizationId(request.getOrganizationId());
        endpoint.setUrl(url);
        endpoint.setSecret(request.getSecret().trim());
        endpoint.setEventTypes(eventTypes);
        endpoint.setEnabled(true);
        endpointMapper.insert(endpoint);
        return toResponse(endpoint);
    }

    public List<WebhookResponse> list(Long organizationId) {
        if (organizationId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "organizationId is required");
        }
        List<WebhookEndpoint> rows = endpointMapper.selectList(
                new LambdaQueryWrapper<WebhookEndpoint>()
                        .eq(WebhookEndpoint::getOrganizationId, organizationId)
                        .orderByAsc(WebhookEndpoint::getId));
        List<WebhookResponse> responses = new ArrayList<>();
        for (WebhookEndpoint row : rows) {
            responses.add(toResponse(row));
        }
        return responses;
    }

    public WebhookDeliveryResponse queue(Long id, QueueWebhookRequest request) {
        WebhookEndpoint endpoint = endpointMapper.selectById(id);
        if (endpoint == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown webhook");
        }
        if (!Boolean.TRUE.equals(endpoint.getEnabled())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Webhook is disabled");
        }
        String eventType = request.getEventType().trim().toUpperCase(Locale.ROOT);
        if (!accepts(endpoint, eventType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Event is not enabled for this webhook");
        }
        String payload = request.getPayloadJson().trim();
        Integer httpStatus = null;
        String status = "FAILED";
        try {
            ResponseEntity<Void> response = http.post()
                    .uri(endpoint.getUrl())
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("X-Deego-Event", eventType)
                    .header("X-Deego-Signature", sign(endpoint.getSecret(), payload))
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();
            httpStatus = response.getStatusCode().value();
            status = "SENT";
        } catch (RestClientResponseException ex) {
            httpStatus = ex.getStatusCode().value();
        } catch (Exception ex) {
            status = "FAILED";
        }
        WebhookDelivery delivery = new WebhookDelivery();
        delivery.setEndpointId(endpoint.getId());
        delivery.setEventType(eventType);
        delivery.setPayloadJson(payload);
        delivery.setHttpStatus(httpStatus);
        delivery.setAttempt(1);
        delivery.setStatus(status);
        delivery.setCreatedAt(LocalDateTime.now());
        deliveryMapper.insert(delivery);
        return toDelivery(delivery);
    }

    private String sign(String secret, String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Webhook could not be signed");
        }
    }

    private boolean accepts(WebhookEndpoint endpoint, String eventType) {
        for (String allowed : endpoint.getEventTypes().split(",")) {
            if (eventType.equals(allowed.trim().toUpperCase(Locale.ROOT))) {
                return true;
            }
        }
        return false;
    }

    private String cleanEventTypes(String raw) {
        List<String> types = new ArrayList<>();
        for (String part : raw.split(",")) {
            if (part == null || part.isBlank()) {
                continue;
            }
            types.add(part.trim().toUpperCase(Locale.ROOT));
        }
        if (types.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A webhook needs at least one event");
        }
        return String.join(",", types);
    }

    private WebhookResponse toResponse(WebhookEndpoint endpoint) {
        WebhookResponse response = new WebhookResponse();
        response.setId(endpoint.getId());
        response.setOrganizationId(endpoint.getOrganizationId());
        response.setUrl(endpoint.getUrl());
        response.setEventTypes(endpoint.getEventTypes());
        response.setEnabled(endpoint.getEnabled());
        return response;
    }

    private WebhookDeliveryResponse toDelivery(WebhookDelivery delivery) {
        WebhookDeliveryResponse response = new WebhookDeliveryResponse();
        response.setId(delivery.getId());
        response.setEndpointId(delivery.getEndpointId());
        response.setEventType(delivery.getEventType());
        response.setPayloadJson(delivery.getPayloadJson());
        response.setHttpStatus(delivery.getHttpStatus());
        response.setAttempt(delivery.getAttempt());
        response.setStatus(delivery.getStatus());
        response.setCreatedAt(delivery.getCreatedAt());
        return response;
    }
}
