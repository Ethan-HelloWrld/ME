package com.deego.shipment.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.deego.shipment.domain.Shipment;
import com.deego.shipment.dto.CreateShipmentRequest;
import com.deego.shipment.dto.DaySummaryResponse;
import com.deego.shipment.dto.ShipmentResponse;
import com.deego.shipment.mapper.ShipmentMapper;
import com.deego.shipment.security.BranchScope;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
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
    public ShipmentResponse create(CreateShipmentRequest req, String teamRole, Long callerBranch) {
        String trackingNo = nextTrackingNo();

        Shipment shipment = new Shipment();
        shipment.setTrackingNo(trackingNo);
        shipment.setOrganizationId(req.getOrganizationId());
        shipment.setBranchId(BranchScope.writeBranch(teamRole, callerBranch, req.getBranchId()));
        shipment.setCustomerUserId(req.getCustomerUserId());
        shipment.setExternalOrderNo(req.getExternalOrderNo());
        shipment.setStatus("CREATED");
        shipment.setPickup(pickup(req.getPickup(), req.getHoldReason()));
        if ("HELD".equals(shipment.getPickup())) {
            shipment.setHoldReason(req.getHoldReason().trim());
        }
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

    public ShipmentResponse getByTrackingNo(String trackingNo, String teamRole, Long callerBranch, Long callerOrg) {
        Shipment shipment = require(trackingNo);
        assertSameOrganization(callerOrg, shipment);
        BranchScope.checkRead(teamRole, callerBranch, shipment.getBranchId());
        return toResponse(shipment);
    }

    public List<ShipmentResponse> list(Long requestedBranch, String teamRole, Long callerBranch, Long callerOrg,
            String pickup) {
        Long branchId = BranchScope.readBranch(teamRole, callerBranch, requestedBranch);
        String ready = pickupFilter(pickup);
        LambdaQueryWrapper<Shipment> query = new LambdaQueryWrapper<Shipment>()
                .eq(Shipment::getBranchId, branchId)
                .orderByAsc(Shipment::getId);
        if (ready != null) {
            query.eq(Shipment::getPickup, ready);
        }
        if (callerOrg != null && teamRole != null && !teamRole.isBlank()) {
            query.eq(Shipment::getOrganizationId, callerOrg);
        }
        List<ShipmentResponse> responses = new ArrayList<>();
        for (Shipment shipment : shipmentMapper.selectList(query)) {
            responses.add(toResponse(shipment));
        }
        return responses;
    }

    public ShipmentResponse getLabel(String trackingNo, String teamRole, Long callerBranch, Long callerOrg) {
        // Same row for now; later this can return PDF bytes. Frontend can show
        // labelUrl.
        return getByTrackingNo(trackingNo, teamRole, callerBranch, callerOrg);
    }

    public List<ShipmentResponse> list(Long requestedBranch, String teamRole, Long callerBranch, Long callerOrg,
            String pickup, String status, String search) {
        String normalized = status == null || status.isBlank() ? null : status.trim().toUpperCase(Locale.ROOT);
        if (normalized != null && !STATUSES.contains(normalized))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid status filter");
        String term = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        if (term.length() > 128)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Search is too long");
        // Filter only after the existing organization/branch query; never search another tenant's rows.
        return list(requestedBranch, teamRole, callerBranch, callerOrg, pickup).stream()
                .filter(row -> normalized == null || normalized.equals(row.getStatus()))
                .filter(row -> term.isEmpty() || searchable(row).contains(term)).toList();
    }

    private String searchable(ShipmentResponse row) {
        return String.join(" ", java.util.Objects.toString(row.getTrackingNo(), ""),
                java.util.Objects.toString(row.getExternalOrderNo(), ""),
                java.util.Objects.toString(row.getRecipientName(), "")).toLowerCase(Locale.ROOT);
    }

    private String nextTrackingNo() {
        // Example: DG20261205-4821
        String day = java.time.LocalDate.now()
                .format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE);
        int n = ThreadLocalRandom.current().nextInt(1000, 10000);
        return "DG" + day + "-" + n;
    }

    @Transactional
    public ShipmentResponse cancel(String trackingNo, Long callerOrganizationId, String teamRole, Long callerBranch) {
        return updateStatus(trackingNo, "CANCELLED", null, callerOrganizationId, teamRole, callerBranch);
    }

    public DaySummaryResponse summary(LocalDate day, Long requestedBranch, String teamRole,
            Long callerBranch, Long callerOrg) {
        if (day == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Day is required");
        }
        Long branchId = null;
        boolean scoped = teamRole != null && !teamRole.isBlank();
        if (scoped) {
            branchId = BranchScope.readBranch(teamRole, callerBranch, requestedBranch);
        }
        LocalDateTime now = LocalDateTime.now();
        DaySummaryResponse summary = new DaySummaryResponse();
        summary.setDay(day);
        for (Shipment shipment : shipmentMapper.selectList(new LambdaQueryWrapper<>())) {
            if (scoped && (branchId == null || !branchId.equals(shipment.getBranchId()))) {
                continue;
            }
            if (scoped && callerOrg != null && !callerOrg.equals(shipment.getOrganizationId())) {
                continue;
            }
            if ("DELIVERED".equals(shipment.getStatus()) && onDay(shipment.getDeliveredAt(), day)) {
                summary.setDelivered(summary.getDelivered() + 1);
                if (shipment.getPromisedEnd() != null
                        && !shipment.getDeliveredAt().isAfter(shipment.getPromisedEnd())) {
                    summary.setOnTime(summary.getOnTime() + 1);
                }
            }
            if ("FAILED".equals(shipment.getStatus()) && onDay(shipment.getDeliveredAt(), day)) {
                summary.setFailed(summary.getFailed() + 1);
            }
            if (isLate(shipment, day, now)) {
                summary.setLate(summary.getLate() + 1);
                summary.getLateTrackingNos().add(shipment.getTrackingNo());
            }
        }
        return summary;
    }

    @Transactional
    public ShipmentResponse updateStatus(String trackingNo, String status, LocalDateTime occurredAt,
            Long callerOrganizationId, String teamRole, Long callerBranch) {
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
        assertSameOrganization(callerOrganizationId, shipment);
        BranchScope.checkWrite(teamRole, callerBranch, shipment.getBranchId());
        if (next.equals(shipment.getStatus())) {
            return toResponse(shipment);
        }
        if (CLOSED.contains(shipment.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Shipment is closed");
        }
        ShipmentTransitions.check(shipment.getStatus(), next);
        if ("OUT_FOR_DELIVERY".equals(next) && "HELD".equals(shipment.getPickup())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This parcel is held");
        }
        shipment.setStatus(next);
        shipment.setUpdatedAt(LocalDateTime.now());
        if (("DELIVERED".equals(next) || "FAILED".equals(next)) && shipment.getDeliveredAt() == null) {
            shipment.setDeliveredAt(occurredAt != null ? occurredAt : LocalDateTime.now());
        }
        shipmentMapper.updateById(shipment);
        return toResponse(shipment);
    }

    @Transactional
    public ShipmentResponse reschedule(String trackingNo, LocalDateTime promisedStart, LocalDateTime promisedEnd,
            Long callerOrganizationId, String teamRole, Long callerBranch) {
        if (promisedEnd == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A promised end is required");
        }
        Shipment shipment = require(trackingNo);
        assertSameOrganization(callerOrganizationId, shipment);
        BranchScope.checkWrite(teamRole, callerBranch, shipment.getBranchId());
        if (CLOSED.contains(shipment.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Shipment is closed");
        }
        LocalDateTime start = promisedStart != null ? promisedStart : shipment.getPromisedStart();
        if (start != null && start.isAfter(promisedEnd)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The promised window is invalid");
        }
        shipment.setPromisedStart(start);
        shipment.setPromisedEnd(promisedEnd);
        shipment.setCurrentEta(promisedEnd);
        shipment.setStatus("RESCHEDULED");
        shipment.setUpdatedAt(LocalDateTime.now());
        shipmentMapper.updateById(shipment);
        return toResponse(shipment);
    }

    @Transactional
    public ShipmentResponse release(String trackingNo, Long callerOrganizationId, String teamRole, Long callerBranch) {
        Shipment shipment = require(trackingNo);
        assertSameOrganization(callerOrganizationId, shipment);
        BranchScope.checkWrite(teamRole, callerBranch, shipment.getBranchId());
        if (CLOSED.contains(shipment.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Shipment is closed");
        }
        if (!"READY".equals(shipment.getPickup())) {
            shipmentMapper.update(null, new LambdaUpdateWrapper<Shipment>()
                    .eq(Shipment::getId, shipment.getId())
                    .set(Shipment::getPickup, "READY")
                    .set(Shipment::getHoldReason, null)
                    .set(Shipment::getUpdatedAt, LocalDateTime.now()));
            shipment.setPickup("READY");
            shipment.setHoldReason(null);
        }
        return toResponse(shipment);
    }

    private Shipment require(String trackingNo) {
        Shipment shipment = shipmentMapper.selectOne(
                new LambdaQueryWrapper<Shipment>().eq(Shipment::getTrackingNo, trackingNo));
        if (shipment == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Shipment not found");
        }
        return shipment;
    }

    private void assertSameOrganization(Long callerOrganizationId, Shipment shipment) {
        if (callerOrganizationId != null && !callerOrganizationId.equals(shipment.getOrganizationId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Shipment belongs to another organization");
        }
    }

    private ShipmentResponse toResponse(Shipment s) {
        ShipmentResponse r = new ShipmentResponse();
        r.setId(s.getId());
        r.setTrackingNo(s.getTrackingNo());
        r.setOrganizationId(s.getOrganizationId());
        r.setBranchId(s.getBranchId());
        r.setCustomerUserId(s.getCustomerUserId());
        r.setExternalOrderNo(s.getExternalOrderNo());
        r.setStatus(s.getStatus());
        r.setPickup(s.getPickup());
        r.setHoldReason(s.getHoldReason());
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
        r.setDeliveredAt(s.getDeliveredAt());
        return r;
    }

    private String pickup(String raw, String reason) {
        if (raw == null || raw.isBlank()) {
            return "READY";
        }
        String value = raw.trim().toUpperCase(Locale.ROOT);
        if ("READY".equals(value)) {
            return "READY";
        }
        if (!"HELD".equals(value)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pickup must be READY or HELD");
        }
        if (reason == null || reason.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A held parcel needs a reason");
        }
        if (reason.trim().length() > 64) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Hold reason is too long");
        }
        return "HELD";
    }

    private String pickupFilter(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String value = raw.trim().toUpperCase(Locale.ROOT);
        if (!"READY".equals(value) && !"HELD".equals(value)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pickup must be READY or HELD");
        }
        return value;
    }

    private boolean onDay(LocalDateTime time, LocalDate day) {
        return time != null && time.toLocalDate().equals(day);
    }

    private boolean isLate(Shipment shipment, LocalDate day, LocalDateTime now) {
        if (shipment.getPromisedEnd() == null || !shipment.getPromisedEnd().toLocalDate().equals(day)) {
            return false;
        }
        if ("CANCELLED".equals(shipment.getStatus())) {
            return false;
        }
        if (shipment.getDeliveredAt() != null) {
            return shipment.getDeliveredAt().isAfter(shipment.getPromisedEnd());
        }
        return shipment.getPromisedEnd().isBefore(now);
    }
}
