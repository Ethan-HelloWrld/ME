package com.deego.tracking.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.tracking.client.NotificationClient;
import com.deego.tracking.client.RoutingClient;
import com.deego.tracking.client.ShipmentClient;
import com.deego.tracking.messaging.StatusEventPublisher;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.deego.tracking.domain.TrackingEvent;
import com.deego.tracking.dto.RecordEventRequest;
import com.deego.tracking.dto.TrackingEventResponse;
import com.deego.tracking.mapper.TrackingEventMapper;
import feign.FeignException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TrackingService {

    private static final Logger log = LoggerFactory.getLogger(TrackingService.class);

    private static final Set<String> TYPES = Set.of(
            "BOOKED", "ARRIVED", "SORTED", "PICKED_UP", "OUT_FOR_DELIVERY",
            "DELIVERED", "FAILED", "DELAYED", "RESCHEDULED");

    private static final Set<String> CLOSED = Set.of("DELIVERED", "FAILED", "CANCELLED");

    private final TrackingEventMapper eventMapper;
    private final ShipmentClient shipmentClient;
    private final NotificationClient notificationClient;
    private final RoutingClient routingClient;
    private final StatusEventPublisher statusEventPublisher;
    private final ObjectMapper objectMapper;

    public TrackingService(TrackingEventMapper eventMapper,
                           ShipmentClient shipmentClient,
                           NotificationClient notificationClient,
                           RoutingClient routingClient,
                           StatusEventPublisher statusEventPublisher,
                           ObjectMapper objectMapper) {
        this.eventMapper = eventMapper;
        this.shipmentClient = shipmentClient;
        this.notificationClient = notificationClient;
        this.routingClient = routingClient;
        this.statusEventPublisher = statusEventPublisher;
        this.objectMapper = objectMapper;
    }

    public void checkAccess(String trackingNo, Long org, Long branch, String team, boolean write) {
        if (org == null && branch == null && team == null) return; // Private service calls.
        if (org == null || branch == null || team == null)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Organization and branch are required");
        try {
            Map<String, Object> row = shipmentClient.scopedGet(trackingNo, org, branch, team);
            if (!(row.get("organizationId") instanceof Number organization) || organization.longValue() != org
                    || ((write || !"OWNER".equals(team)) && (!(row.get("branchId") instanceof Number recordBranch)
                        || recordBranch.longValue() != branch)))
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Shipment is outside scope");
        } catch (FeignException ex) {
            throw shipmentError(ex);
        }
    }

    private ResponseStatusException shipmentError(FeignException ex) {
        return switch (ex.status()) {
            case 400 -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid shipment transition");
            case 403 -> new ResponseStatusException(HttpStatus.FORBIDDEN, "Shipment is outside scope");
            case 404 -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Shipment not found");
            case 409 -> new ResponseStatusException(HttpStatus.CONFLICT, "Shipment cannot accept this scan");
            default -> new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Shipment service unavailable");
        };
    }

    @Transactional
    public TrackingEventResponse record(RecordEventRequest req) {
        String type = req.getEventType().trim().toUpperCase(Locale.ROOT);
        if (!TYPES.contains(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid eventType");
        }
        String failureReason = cleanFailureReason(type, req.getFailureReason());
        String mediaRef = cleanMediaRef(req.getMediaRef());
        rejectIfClosed(req.getTrackingNo().trim());
        rejectIfHeld(req.getTrackingNo().trim(), type);

        TrackingEvent event = new TrackingEvent();
        event.setTrackingNo(req.getTrackingNo().trim());
        event.setEventType(type);
        event.setOccurredAt(req.getOccurredAt() != null ? req.getOccurredAt() : LocalDateTime.now());
        event.setActorType(req.getActorType());
        event.setActorId(req.getActorId());
        event.setLat(req.getLat());
        event.setLng(req.getLng());
        event.setFailureReason(failureReason);
        event.setMediaRef(mediaRef);
        event.setPayloadJson(req.getPayloadJson());
        event.setCreatedAt(LocalDateTime.now());

        eventMapper.insert(event);
        syncShipmentStatus(event);
        notifyScan(event);
        markStop(event);
        return toResponse(event);
    }

    private String cleanFailureReason(String type, String reason) {
        if (!"FAILED".equals(type)) {
            return reason == null || reason.isBlank() ? null : reason.trim();
        }
        if (reason == null || reason.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A failed delivery needs a reason");
        }
        String cleaned = reason.trim();
        if (cleaned.length() > 64) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Failure reason is too long");
        }
        return cleaned;
    }

    private String cleanMediaRef(String mediaRef) {
        if (mediaRef == null || mediaRef.isBlank()) {
            return null;
        }
        String cleaned = mediaRef.trim();
        if (cleaned.length() > 512) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Media reference is too long");
        }
        return cleaned;
    }

    private void notifyScan(TrackingEvent event) {
        if (statusEventPublisher.publish(event)) {
            return;
        }
        try {
            Map<String, Object> body = new HashMap<>();
            body.put("trackingNo", event.getTrackingNo());
            body.put("eventType", event.getEventType());
            if (event.getFailureReason() != null) {
                body.put("failureReason", event.getFailureReason());
            }
            if (event.getMediaRef() != null) {
                body.put("mediaRef", event.getMediaRef());
            }
            String payload = objectMapper.writeValueAsString(body);
            notificationClient.record(Map.of(
                    "channel", "WS",
                    "target", event.getTrackingNo(),
                    "templateKey", "SCAN_" + event.getEventType(),
                    "payloadJson", payload));
        } catch (JsonProcessingException ex) {
            log.warn("Could not build notification for {}: {}", event.getTrackingNo(), ex.toString());
        } catch (Exception ex) {
            log.warn("Could not notify for {} {}: {}", event.getTrackingNo(), event.getEventType(), ex.toString());
        }
    }

    private void markStop(TrackingEvent event) {
        if (!"DELIVERED".equals(event.getEventType()) && !"FAILED".equals(event.getEventType())) {
            return;
        }
        try {
            Map<String, String> body = new HashMap<>();
            body.put("trackingNo", event.getTrackingNo());
            body.put("arrivedAt", event.getOccurredAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME));
            routingClient.markActual(body);
        } catch (Exception ex) {
            log.warn("Could not stamp the stop for {}: {}", event.getTrackingNo(), ex.toString());
        }
    }

    private void rejectIfHeld(String trackingNo, String type) {
        if (!"PICKED_UP".equals(type) && !"OUT_FOR_DELIVERY".equals(type)) {
            return;
        }
        try {
            Map<String, Object> shipment = shipmentClient.get(trackingNo);
            Object pickup = shipment.get("pickup");
            if (pickup != null && "HELD".equals(pickup.toString())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "This parcel is held");
            }
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (FeignException ex) {
            throw shipmentError(ex);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Shipment service unavailable");
        }
    }

    private void rejectIfClosed(String trackingNo) {
        try {
            Map<String, Object> shipment = shipmentClient.get(trackingNo);
            Object status = shipment.get("status");
            if (status != null && CLOSED.contains(status.toString())) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Shipment is closed");
            }
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (FeignException ex) {
            throw shipmentError(ex);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Shipment service unavailable");
        }
    }

    private void syncShipmentStatus(TrackingEvent event) {
        String shipmentStatus = toShipmentStatus(event.getEventType());
        if (shipmentStatus == null) {
            return;
        }
        try {
            Map<String, String> body = new HashMap<>();
            body.put("status", shipmentStatus);
            body.put("occurredAt", event.getOccurredAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME));
            shipmentClient.updateStatus(event.getTrackingNo(), body);
        } catch (FeignException ex) {
            throw shipmentError(ex);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Shipment service unavailable");
        }
    }

    private String toShipmentStatus(String eventType) {
        return switch (eventType) {
            case "BOOKED" -> "CREATED";
            case "ARRIVED" -> "AT_WAREHOUSE";
            case "SORTED" -> "SORTED";
            case "PICKED_UP", "OUT_FOR_DELIVERY" -> "OUT_FOR_DELIVERY";
            case "DELIVERED" -> "DELIVERED";
            case "FAILED" -> "FAILED";
            case "DELAYED" -> "DELAYED";
            case "RESCHEDULED" -> "RESCHEDULED";
            default -> null;
        };
    }

    public List<TrackingEventResponse> history(String trackingNo) {
        List<TrackingEvent> events = eventMapper.selectList(
                new LambdaQueryWrapper<TrackingEvent>()
                        .eq(TrackingEvent::getTrackingNo, trackingNo)
                        .orderByAsc(TrackingEvent::getOccurredAt)
                        .orderByAsc(TrackingEvent::getId));
        return events.stream().map(this::toResponse).collect(Collectors.toList());
    }

    private TrackingEventResponse toResponse(TrackingEvent e) {
        TrackingEventResponse r = new TrackingEventResponse();
        r.setId(e.getId());
        r.setTrackingNo(e.getTrackingNo());
        r.setEventType(e.getEventType());
        r.setOccurredAt(e.getOccurredAt());
        r.setActorType(e.getActorType());
        r.setActorId(e.getActorId());
        r.setLat(e.getLat());
        r.setLng(e.getLng());
        r.setFailureReason(e.getFailureReason());
        r.setMediaRef(e.getMediaRef());
        r.setPayloadJson(e.getPayloadJson());
        return r;
    }
}
