package com.deego.shipment.controller;

import com.deego.shipment.client.ActivityLog;
import com.deego.shipment.dto.CreateShipmentRequest;
import com.deego.shipment.dto.DaySummaryResponse;
import com.deego.shipment.dto.ShipmentResponse;
import com.deego.shipment.service.ShipmentService;
import com.deego.shipment.dto.UpdateStatusRequest;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/shipments")
public class ShipmentController {

    private final ShipmentService shipmentService;
    private final ActivityLog activityLog;

    public ShipmentController(ShipmentService shipmentService, ActivityLog activityLog) {
        this.shipmentService = shipmentService;
        this.activityLog = activityLog;
    }

    @PostMapping
    public ShipmentResponse create(
            @Valid @RequestBody CreateShipmentRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        if (organizationId != null) {
            request.setOrganizationId(organizationId);
        }
        ShipmentResponse response = shipmentService.create(request, teamRole, branchId);
        String detail = "HELD".equals(response.getPickup())
                ? "Booked " + response.getTrackingNo() + " held"
                : "Booked " + response.getTrackingNo() + " ready";
        activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                "BOOK_SHIPMENT", "SHIPMENT", response.getTrackingNo(), detail);
        return response;
    }

    @GetMapping
    public List<ShipmentResponse> list(
            @RequestParam(required = false) Long branchId,
            @RequestParam(required = false) String pickup,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long callerBranch,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return shipmentService.list(branchId, teamRole, callerBranch, organizationId, pickup, status, search);
    }

    @GetMapping("/summary")
    public DaySummaryResponse summary(
            @RequestParam LocalDate day,
            @RequestParam(required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long callerBranch,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return shipmentService.summary(day, branchId, teamRole, callerBranch, organizationId);
    }

    @GetMapping("/{trackingNo}")
    public ShipmentResponse get(
            @PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return shipmentService.getByTrackingNo(trackingNo, teamRole, branchId, organizationId);
    }

    @GetMapping("/{trackingNo}/label")
    public ShipmentResponse label(
            @PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return shipmentService.getLabel(trackingNo, teamRole, branchId, organizationId);
    }

    @PatchMapping("/{trackingNo}/status")
    public ShipmentResponse updateStatus(
            @PathVariable String trackingNo,
            @Valid @RequestBody UpdateStatusRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        ShipmentResponse response = shipmentService.updateStatus(
                trackingNo, request.getStatus(), request.getOccurredAt(), organizationId, teamRole, branchId);
        if (userId != null) {
            activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                    "STATUS_CHANGE", "SHIPMENT", response.getTrackingNo(),
                    "Set " + response.getTrackingNo() + " to " + response.getStatus());
        }
        return response;
    }

    @PostMapping("/{trackingNo}/cancel")
    public ShipmentResponse cancel(
            @PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        ShipmentResponse response = shipmentService.cancel(trackingNo, organizationId, teamRole, branchId);
        activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                "CANCEL_SHIPMENT", "SHIPMENT", response.getTrackingNo(), "Cancelled " + response.getTrackingNo());
        return response;
    }

    @PostMapping("/{trackingNo}/release")
    public ShipmentResponse release(
            @PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        ShipmentResponse response = shipmentService.release(trackingNo, organizationId, teamRole, branchId);
        activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                "RELEASE_SHIPMENT", "SHIPMENT", response.getTrackingNo(), "Released " + response.getTrackingNo());
        return response;
    }
}
