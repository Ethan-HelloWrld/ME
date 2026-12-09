package com.deego.shipment.controller;

import com.deego.shipment.dto.CreateShipmentRequest;
import com.deego.shipment.dto.ShipmentResponse;
import com.deego.shipment.service.ShipmentService;
import com.deego.shipment.dto.UpdateStatusRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/shipments")
public class ShipmentController {

    private final ShipmentService shipmentService;

    public ShipmentController(ShipmentService shipmentService) {
        this.shipmentService = shipmentService;
    }

    @PostMapping
    public ShipmentResponse create(
            @Valid @RequestBody CreateShipmentRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId) {
        if (organizationId != null) {
            request.setOrganizationId(organizationId);
        }
        return shipmentService.create(request);
    }

    @GetMapping("/{trackingNo}")
    public ShipmentResponse get(@PathVariable String trackingNo) {
        return shipmentService.getByTrackingNo(trackingNo);
    }

    @GetMapping("/{trackingNo}/label")
    public ShipmentResponse label(@PathVariable String trackingNo) {
        return shipmentService.getLabel(trackingNo);
    }

    @PatchMapping("/{trackingNo}/status")
    public ShipmentResponse updateStatus(
            @PathVariable String trackingNo,
            @Valid @RequestBody UpdateStatusRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId) {
        return shipmentService.updateStatus(trackingNo, request.getStatus(), organizationId);
    }

    @PostMapping("/{trackingNo}/cancel")
    public ShipmentResponse cancel(
            @PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId) {
        return shipmentService.cancel(trackingNo, organizationId);
    }
}