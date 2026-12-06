package com.deego.shipment.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.shipment.domain.Shipment;
import com.deego.shipment.dto.CreateShipmentRequest;
import com.deego.shipment.dto.ShipmentResponse;
import com.deego.shipment.mapper.ShipmentMapper;
import java.time.LocalDateTime;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ShipmentService {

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
    public ShipmentResponse updateStatus(String trackingNo, String status) {
        Shipment shipment = shipmentMapper.selectOne(
                new LambdaQueryWrapper<Shipment>().eq(Shipment::getTrackingNo, trackingNo));
        if (shipment == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Shipment not found");
        }
        shipment.setStatus(status.trim().toUpperCase());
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