package com.deego.tracking.controller;

import com.deego.tracking.dto.RecordEventRequest;
import com.deego.tracking.dto.TrackingEventResponse;
import com.deego.tracking.service.TrackingService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/tracking")
public class TrackingController {

    private final TrackingService trackingService;

    public TrackingController(TrackingService trackingService) {
        this.trackingService = trackingService;
    }

    @PostMapping("/events")
    public TrackingEventResponse record(@Valid @RequestBody RecordEventRequest request) {
        return trackingService.record(request);
    }

    @GetMapping("/{trackingNo}")
    public List<TrackingEventResponse> history(@PathVariable String trackingNo) {
        return trackingService.history(trackingNo);
    }
}