package com.deego.shipment.controller;

import com.deego.shipment.client.ActivityLog;
import com.deego.shipment.dto.CreateShipmentRequest;
import com.deego.shipment.dto.LabelResponse;
import com.deego.shipment.dto.PartnerBookRequest;
import com.deego.shipment.dto.RescheduleRequest;
import com.deego.shipment.dto.ShipmentResponse;
import com.deego.shipment.service.ShipmentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/partner/v1/shipments")
public class PartnerController {

    private final ShipmentService shipmentService;
    private final ActivityLog activityLog;

    public PartnerController(ShipmentService shipmentService, ActivityLog activityLog) {
        this.shipmentService = shipmentService;
        this.activityLog = activityLog;
    }

    @PostMapping
    public ShipmentResponse book(
            @Valid @RequestBody PartnerBookRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        requireOrganization(organizationId);
        ShipmentResponse response = shipmentService.create(toCreate(request, organizationId), teamRole, branchId);
        String detail = "HELD".equals(response.getPickup())
                ? "Booked " + response.getTrackingNo() + " held"
                : "Booked " + response.getTrackingNo() + " ready";
        activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                "BOOK_SHIPMENT", "SHIPMENT", response.getTrackingNo(), detail);
        return response;
    }

    @GetMapping("/{trackingNo}")
    public ShipmentResponse track(
            @PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        requireOrganization(organizationId);
        return shipmentService.getByTrackingNo(trackingNo, teamRole, branchId, organizationId);
    }

    @GetMapping("/{trackingNo}/label")
    public LabelResponse label(
            @PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        requireOrganization(organizationId);
        ShipmentResponse shipment = shipmentService.getByTrackingNo(trackingNo, teamRole, branchId, organizationId);
        LabelResponse label = new LabelResponse();
        label.setTrackingNo(shipment.getTrackingNo());
        label.setLabelUrl(shipment.getLabelUrl());
        return label;
    }

    @PostMapping("/{trackingNo}/reschedule")
    public ShipmentResponse reschedule(
            @PathVariable String trackingNo,
            @RequestBody(required = false) RescheduleRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        requireOrganization(organizationId);
        if (request == null) {
            request = new RescheduleRequest();
        }
        ShipmentResponse response = shipmentService.reschedule(
                trackingNo, request.getPromisedStart(), request.getPromisedEnd(),
                organizationId, teamRole, branchId);
        activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                "STATUS_CHANGE", "SHIPMENT", response.getTrackingNo(),
                "Rescheduled " + response.getTrackingNo());
        return response;
    }

    private static void requireOrganization(Long organizationId) {
        if (organizationId == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this organization");
        }
    }

    private static CreateShipmentRequest toCreate(PartnerBookRequest request, Long organizationId) {
        CreateShipmentRequest create = new CreateShipmentRequest();
        create.setOrganizationId(organizationId);
        create.setBranchId(request.getBranchId());
        create.setCustomerUserId(request.getCustomerUserId());
        create.setExternalOrderNo(request.getExternalOrderNo());
        create.setSenderName(request.getSenderName());
        create.setSenderPhone(request.getSenderPhone());
        create.setSenderAddress(request.getSenderAddress());
        create.setRecipientName(request.getRecipientName());
        create.setRecipientPhone(request.getRecipientPhone());
        create.setRecipientAddress(request.getRecipientAddress());
        create.setRecipientLat(request.getRecipientLat());
        create.setRecipientLng(request.getRecipientLng());
        create.setWarehouseId(request.getWarehouseId());
        create.setWeightKg(request.getWeightKg());
        create.setNotes(request.getNotes());
        create.setPromisedStart(request.getPromisedStart());
        create.setPromisedEnd(request.getPromisedEnd());
        create.setPickup(request.getPickup());
        create.setHoldReason(request.getHoldReason());
        return create;
    }
}
