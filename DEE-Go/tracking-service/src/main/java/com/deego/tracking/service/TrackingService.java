package com.deego.tracking.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.tracking.domain.TrackingEvent;
import com.deego.tracking.dto.RecordEventRequest;
import com.deego.tracking.dto.TrackingEventResponse;
import com.deego.tracking.mapper.TrackingEventMapper;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class TrackingService {

    private static final Set<String> TYPES = Set.of(
            "BOOKED", "ARRIVED", "SORTED", "PICKED_UP", "OUT_FOR_DELIVERY",
            "DELIVERED", "FAILED", "DELAYED", "RESCHEDULED");

    private final TrackingEventMapper eventMapper;

    public TrackingService(TrackingEventMapper eventMapper) {
        this.eventMapper = eventMapper;
    }

    @Transactional
    public TrackingEventResponse record(RecordEventRequest req) {
        String type = req.getEventType().trim().toUpperCase(Locale.ROOT);
        if (!TYPES.contains(type)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid eventType");
        }

        TrackingEvent event = new TrackingEvent();
        event.setTrackingNo(req.getTrackingNo().trim());
        event.setEventType(type);
        event.setOccurredAt(req.getOccurredAt() != null ? req.getOccurredAt() : LocalDateTime.now());
        event.setActorType(req.getActorType());
        event.setActorId(req.getActorId());
        event.setLat(req.getLat());
        event.setLng(req.getLng());
        event.setFailureReason(req.getFailureReason());
        event.setMediaRef(req.getMediaRef());
        event.setPayloadJson(req.getPayloadJson());
        event.setCreatedAt(LocalDateTime.now());

        eventMapper.insert(event);
        // Next milestone: Feign → shipment-service to refresh current status
        return toResponse(event);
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