package com.deego.tracking.controller;

import com.deego.tracking.client.ActivityLog;
import com.deego.tracking.dto.RecordEventRequest;
import com.deego.tracking.dto.TrackingEventResponse;
import com.deego.tracking.service.TrackingService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/tracking")
public class TrackingController {

    private final TrackingService trackingService;
    private final ActivityLog activityLog;

    public TrackingController(TrackingService trackingService, ActivityLog activityLog) {
        this.trackingService = trackingService;
        this.activityLog = activityLog;
    }

    @PostMapping("/events")
    public TrackingEventResponse record(
            @Valid @RequestBody RecordEventRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        trackingService.checkAccess(request.getTrackingNo(), organizationId, branchId, teamRole, true);
        TrackingEventResponse response = trackingService.record(request);
        String detail = response.getEventType() + " " + response.getTrackingNo();
        if ("FAILED".equals(response.getEventType()) && response.getFailureReason() != null) {
            detail = detail + " " + response.getFailureReason();
        }
        activityLog.record(organizationId, branchId, userId, teamRole,
                "SCAN", "SHIPMENT", response.getTrackingNo(), detail);
        return response;
    }

    @GetMapping("/{trackingNo}")
    public List<TrackingEventResponse> history(@PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        trackingService.checkAccess(trackingNo, organizationId, branchId, teamRole, false);
        return trackingService.history(trackingNo);
    }
}
