package com.deego.shipment.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.shipment.domain.Shipment;
import com.deego.shipment.dto.CreateShipmentRequest;
import com.deego.shipment.dto.ShipmentResponse;
import com.deego.shipment.mapper.ShipmentMapper;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ShipmentService {

    private static final Set<String> STATUSES = Set.of(
            "CREATED", "AT_WAREHOUSE", "SORTED", "OUT_FOR_DELIVERY",
            "DELIVERED", "FAILED", "RESCHEDULED", "DELAYED", "CANCELLED");

    private static final Set<String> CLOSED = Set.of("DELIVERED", "FAILED", "CANCELLED");

    private final ShipmentMapper shipmentMapper;

    public ShipmentService(ShipmentMapper shipmentMapper) {
        this.shipmentMapper = shipmentMapper;
    }

    @Transactional
    public ShipmentResponse create(CreateShipmentRequest req) {
        String trackingNo = nextTrackingNo();

        Shipment shipment = new Shipment();
        shipment.setTrackingNo(trackingNo);
        shipment.setOrganizationId(req.getOrganizationId());
        shipment.setCustomerUserId(req.getCustomerUserId());
        shipment.setExternalOrderNo(req.getExternalOrderNo());
        shipment.setStatus("CREATED");
        shipment.setSenderName(req.getSenderName());
        shipment.setSenderPhone(req.getSenderPhone());
        shipment.setSenderAddress(req.getSenderAddress());
        shipment.setRecipientName(req.getRecipientName());
        shipment.setRecipientPhone(req.getRecipientPhone());
        shipment.setRecipientAddress(req.getRecipientAddress());
        shipment.setRecipientLat(req.getRecipientLat());
        shipment.setRecipientLng(req.getRecipientLng());
        shipment.setWarehouseId(req.getWarehouseId() != null ? req.getWarehouseId() : 1L);
        shipment.setWeightKg(req.getWeightKg());
        shipment.setNotes(req.getNotes());
        shipment.setPromisedStart(req.getPromisedStart());
        shipment.setPromisedEnd(req.getPromisedEnd());
        shipment.setCurrentEta(req.getPromisedEnd());
        shipment.setLabelUrl("/labels/" + trackingNo + ".pdf");
        shipment.setCreatedAt(LocalDateTime.now());
        shipment.setUpdatedAt(LocalDateTime.now());

        shipmentMapper.insert(shipment);
        return toResponse(shipment);
    }

    public ShipmentResponse getByTrackingNo(String trackingNo) {
        Shipment shipment = shipmentMapper.selectOne(
                new LambdaQueryWrapper<Shipment>().eq(Shipment::getTrackingNo, trackingNo));
        if (shipment == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Shipment not found");
        }
        return toResponse(shipment);
    }

    public ShipmentResponse getLabel(String trackingNo) {
        // Same row for now; later this can return PDF bytes. Frontend can show
        // labelUrl.
        return getByTrackingNo(trackingNo);
    }

    private String nextTrackingNo() {
        // Example: DG20261205-4821
        String day = java.time.LocalDate.now()
                .format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE);
        int n = ThreadLocalRandom.current().nextInt(1000, 10000);
        return "DG" + day + "-" + n;
    }

    @Transactional
    public ShipmentResponse cancel(String trackingNo, Long callerOrganizationId) {
        return updateStatus(trackingNo, "CANCELLED", callerOrganizationId);
    }

    @Transactional
    public ShipmentResponse updateStatus(String trackingNo, String status, Long callerOrganizationId) {
        if (status == null || status.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid status");
        }
        String next = status.trim().toUpperCase(Locale.ROOT);
        if (!STATUSES.contains(next)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid status");
        }
        Shipment shipment = shipmentMapper.selectOne(
                new LambdaQueryWrapper<Shipment>().eq(Shipment::getTrackingNo, trackingNo));
        if (shipment == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Shipment not found");
        }
        if (callerOrganizationId != null
                && !callerOrganizationId.equals(shipment.getOrganizationId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Shipment belongs to another organization");
        }
        if (next.equals(shipment.getStatus())) {
            return toResponse(shipment);
        }
        if (CLOSED.contains(shipment.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Shipment is closed");
        }
        shipment.setStatus(next);
        shipment.setUpdatedAt(LocalDateTime.now());
        shipmentMapper.updateById(shipment);
        return toResponse(shipment);
    }

    private ShipmentResponse toResponse(Shipment s) {
        ShipmentResponse r = new ShipmentResponse();
        r.setId(s.getId());
        r.setTrackingNo(s.getTrackingNo());
        r.setOrganizationId(s.getOrganizationId());
        r.setCustomerUserId(s.getCustomerUserId());
        r.setExternalOrderNo(s.getExternalOrderNo());
        r.setStatus(s.getStatus());
        r.setSenderName(s.getSenderName());
        r.setSenderPhone(s.getSenderPhone());
        r.setSenderAddress(s.getSenderAddress());
        r.setRecipientName(s.getRecipientName());
        r.setRecipientPhone(s.getRecipientPhone());
        r.setRecipientAddress(s.getRecipientAddress());
        r.setWeightKg(s.getWeightKg());
        r.setNotes(s.getNotes());
        r.setPromisedStart(s.getPromisedStart());
        r.setPromisedEnd(s.getPromisedEnd());
        r.setCurrentEta(s.getCurrentEta());
        r.setLabelUrl(s.getLabelUrl());
        r.setCreatedAt(s.getCreatedAt());
        return r;
    }
}