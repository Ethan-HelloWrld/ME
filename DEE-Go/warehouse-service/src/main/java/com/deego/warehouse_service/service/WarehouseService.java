package com.deego.warehouse_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.warehouse_service.client.TrackingClient;
import com.deego.warehouse_service.domain.DockScan;
import com.deego.warehouse_service.domain.SortAssignment;
import com.deego.warehouse_service.domain.Warehouse;
import com.deego.warehouse_service.dto.ArriveRequest;
import com.deego.warehouse_service.dto.ArriveResponse;
import com.deego.warehouse_service.dto.BacklogResponse;
import com.deego.warehouse_service.dto.FlowResponse;
import com.deego.warehouse_service.dto.OpenWarehouseRequest;
import com.deego.warehouse_service.dto.ParcelResponse;
import com.deego.warehouse_service.dto.SortRequest;
import com.deego.warehouse_service.dto.SortResponse;
import com.deego.warehouse_service.dto.WarehouseResponse;
import com.deego.warehouse_service.mapper.DockScanMapper;
import com.deego.warehouse_service.mapper.SortAssignmentMapper;
import com.deego.warehouse_service.mapper.WarehouseMapper;
import com.deego.warehouse_service.security.BranchScope;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class WarehouseService {

    private final WarehouseMapper warehouseMapper;
    private final DockScanMapper dockScanMapper;
    private final SortAssignmentMapper sortAssignmentMapper;
    private final TrackingClient trackingClient;

    public WarehouseService(WarehouseMapper warehouseMapper,
            DockScanMapper dockScanMapper,
            SortAssignmentMapper sortAssignmentMapper,
            TrackingClient trackingClient) {
        this.warehouseMapper = warehouseMapper;
        this.dockScanMapper = dockScanMapper;
        this.sortAssignmentMapper = sortAssignmentMapper;
        this.trackingClient = trackingClient;
    }

    @Transactional
    public WarehouseResponse open(OpenWarehouseRequest request, Long callerOrg, Long callerBranch, String teamRole) {
        String code = request.getCode().trim();
        Long branchId = BranchScope.writeBranch(teamRole, callerBranch, request.getBranchId());
        Long organizationId = callerOrg != null ? callerOrg : request.getOrganizationId();
        Warehouse existing = warehouseMapper.selectOne(
                new LambdaQueryWrapper<Warehouse>().eq(Warehouse::getCode, code));
        if (existing != null) {
            if (existing.getBranchId() == null && branchId != null) {
                existing.setBranchId(branchId);
                existing.setOrganizationId(organizationId);
                warehouseMapper.updateById(existing);
            }
            return toResponse(existing);
        }
        Warehouse warehouse = new Warehouse();
        warehouse.setCode(code);
        warehouse.setOrganizationId(organizationId);
        warehouse.setBranchId(branchId);
        warehouse.setName(request.getName().trim());
        warehouse.setAddress(request.getAddress().trim());
        warehouse.setLat(request.getLat());
        warehouse.setLng(request.getLng());
        warehouseMapper.insert(warehouse);
        return toResponse(warehouse);
    }

    public List<WarehouseResponse> list(Long requestedBranch, String teamRole, Long callerBranch, Long callerOrg) {
        Long branchId = BranchScope.readBranch(teamRole, callerBranch, requestedBranch);
        LambdaQueryWrapper<Warehouse> query = new LambdaQueryWrapper<Warehouse>()
                .eq(Warehouse::getBranchId, branchId)
                .orderByAsc(Warehouse::getId);
        if (callerOrg != null && teamRole != null && !teamRole.isBlank()) {
            query.eq(Warehouse::getOrganizationId, callerOrg);
        }
        List<WarehouseResponse> responses = new ArrayList<>();
        for (Warehouse warehouse : warehouseMapper.selectList(query)) {
            responses.add(toResponse(warehouse));
        }
        return responses;
    }

    @Transactional
    public ArriveResponse arrive(ArriveRequest request, Long callerBranch, String teamRole) {
        Warehouse warehouse = requireWarehouse(request.getWarehouseId());
        BranchScope.checkWrite(teamRole, callerBranch, warehouse.getBranchId());
        String trackingNo = request.getTrackingNo().trim();

        DockScan scan = new DockScan();
        scan.setWarehouseId(warehouse.getId());
        scan.setTrackingNo(trackingNo);
        scan.setScannedAt(LocalDateTime.now());
        dockScanMapper.insert(scan);

        trackingClient.record(Map.of(
                "trackingNo", trackingNo,
                "eventType", "ARRIVED",
                "actorType", "WAREHOUSE",
                "actorId", warehouse.getId()));

        ArriveResponse response = new ArriveResponse();
        response.setScanId(scan.getId());
        response.setWarehouseId(warehouse.getId());
        response.setTrackingNo(trackingNo);
        response.setScannedAt(scan.getScannedAt());
        response.setBranchId(warehouse.getBranchId());
        return response;
    }

    @Transactional
    public SortResponse sort(SortRequest request, Long callerBranch, String teamRole) {
        Warehouse warehouse = requireWarehouse(request.getWarehouseId());
        BranchScope.checkWrite(teamRole, callerBranch, warehouse.getBranchId());
        String trackingNo = request.getTrackingNo().trim();
        if (latestScan(trackingNo) == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Parcel has not arrived");
        }

        SortAssignment assignment = new SortAssignment();
        assignment.setWarehouseId(warehouse.getId());
        assignment.setTrackingNo(trackingNo);
        assignment.setRouteCode(request.getRouteCode().trim());
        assignment.setWaveCode(request.getWaveCode());
        assignment.setSortedAt(LocalDateTime.now());
        try {
            sortAssignmentMapper.insert(assignment);
        } catch (DuplicateKeyException ex) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Parcel is already sorted");
        }

        trackingClient.record(Map.of(
                "trackingNo", trackingNo,
                "eventType", "SORTED",
                "actorType", "WAREHOUSE",
                "actorId", warehouse.getId()));

        SortResponse response = new SortResponse();
        response.setAssignmentId(assignment.getId());
        response.setWarehouseId(warehouse.getId());
        response.setTrackingNo(trackingNo);
        response.setRouteCode(assignment.getRouteCode());
        response.setWaveCode(assignment.getWaveCode());
        response.setSortedAt(assignment.getSortedAt());
        response.setBranchId(warehouse.getBranchId());
        return response;
    }

    public ParcelResponse parcel(String trackingNo, String teamRole, Long callerBranch, Long callerOrg) {
        DockScan scan = latestScan(trackingNo);
        if (scan == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcel has not arrived");
        }
        Warehouse warehouse = warehouseMapper.selectById(scan.getWarehouseId());
        if (warehouse != null) {
            assertSameOrganization(callerOrg, warehouse.getOrganizationId());
            BranchScope.checkRead(teamRole, callerBranch, warehouse.getBranchId());
        }
        SortAssignment assignment = sortAssignmentMapper.selectOne(
                new LambdaQueryWrapper<SortAssignment>().eq(SortAssignment::getTrackingNo, trackingNo));
        ParcelResponse response = new ParcelResponse();
        response.setTrackingNo(trackingNo);
        response.setArrived(true);
        response.setArrivedAt(scan.getScannedAt());
        if (assignment != null) {
            response.setRouteCode(assignment.getRouteCode());
            response.setWaveCode(assignment.getWaveCode());
            response.setSortedAt(assignment.getSortedAt());
            response.setDwellMinutes(minutesBetween(scan.getScannedAt(), assignment.getSortedAt()));
        }
        return response;
    }

    public FlowResponse flow(LocalDate day, Long warehouseId, String teamRole, Long callerBranch, Long callerOrg) {
        if (day == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Day is required");
        }
        if (warehouseId != null) {
            Warehouse warehouse = requireWarehouse(warehouseId);
            assertSameOrganization(callerOrg, warehouse.getOrganizationId());
            BranchScope.checkRead(teamRole, callerBranch, warehouse.getBranchId());
        }
        FlowResponse response = new FlowResponse();
        response.setDay(day);
        response.setWarehouseId(warehouseId);
        List<DockScan> scans = dockScanMapper.selectList(new LambdaQueryWrapper<>());
        List<SortAssignment> sorts = sortAssignmentMapper.selectList(new LambdaQueryWrapper<>());
        Set<String> arrived = new HashSet<>();
        Set<String> sorted = new HashSet<>();
        int dwellTotal = 0;
        int dwellCount = 0;
        for (DockScan scan : scans) {
            if (!includeDock(scan.getWarehouseId(), warehouseId, teamRole, callerBranch, callerOrg)) {
                continue;
            }
            arrived.add(scan.getTrackingNo());
            if (scan.getScannedAt() != null && scan.getScannedAt().toLocalDate().equals(day)) {
                response.setArrived(response.getArrived() + 1);
            }
        }
        for (SortAssignment assignment : sorts) {
            if (!includeDock(assignment.getWarehouseId(), warehouseId, teamRole, callerBranch, callerOrg)) {
                continue;
            }
            sorted.add(assignment.getTrackingNo());
            if (assignment.getSortedAt() == null || !assignment.getSortedAt().toLocalDate().equals(day)) {
                continue;
            }
            response.setSorted(response.getSorted() + 1);
            DockScan scan = latestScan(assignment.getTrackingNo());
            if (scan != null) {
                dwellTotal += minutesBetween(scan.getScannedAt(), assignment.getSortedAt());
                dwellCount++;
            }
        }
        int waiting = 0;
        for (String trackingNo : arrived) {
            if (!sorted.contains(trackingNo)) {
                waiting++;
            }
        }
        response.setWaiting(waiting);
        response.setAverageDwellMinutes(dwellCount == 0 ? 0 : dwellTotal / dwellCount);
        return response;
    }

    private boolean includeDock(Long dockId, Long requestedId, String teamRole, Long callerBranch, Long callerOrg) {
        if (requestedId != null && !requestedId.equals(dockId)) {
            return false;
        }
        if (teamRole == null || teamRole.isBlank()) {
            return true;
        }
        Warehouse warehouse = warehouseMapper.selectById(dockId);
        if (warehouse == null) {
            return false;
        }
        if (callerOrg != null && warehouse.getOrganizationId() != null
                && !callerOrg.equals(warehouse.getOrganizationId())) {
            return false;
        }
        if (warehouse.getBranchId() == null || "OWNER".equals(teamRole.trim().toUpperCase())) {
            return true;
        }
        return warehouse.getBranchId().equals(callerBranch);
    }

    private int minutesBetween(LocalDateTime start, LocalDateTime end) {
        if (start == null || end == null || end.isBefore(start)) {
            return 0;
        }
        long minutes = Duration.between(start, end).toMinutes();
        return minutes > Integer.MAX_VALUE ? Integer.MAX_VALUE : (int) minutes;
    }

    public BacklogResponse backlog(Long warehouseId, String teamRole, Long callerBranch, Long callerOrg) {
        Warehouse warehouse = requireWarehouse(warehouseId);
        assertSameOrganization(callerOrg, warehouse.getOrganizationId());
        BranchScope.checkRead(teamRole, callerBranch, warehouse.getBranchId());
        List<DockScan> scans = dockScanMapper.selectList(
                new LambdaQueryWrapper<DockScan>().eq(DockScan::getWarehouseId, warehouse.getId()));
        List<SortAssignment> sorts = sortAssignmentMapper.selectList(
                new LambdaQueryWrapper<SortAssignment>().eq(SortAssignment::getWarehouseId, warehouse.getId()));

        Set<String> arrived = new HashSet<>();
        for (DockScan scan : scans) {
            arrived.add(scan.getTrackingNo());
        }
        Set<String> sorted = new HashSet<>();
        for (SortAssignment assignment : sorts) {
            sorted.add(assignment.getTrackingNo());
        }
        int waiting = 0;
        for (String trackingNo : arrived) {
            if (!sorted.contains(trackingNo)) {
                waiting++;
            }
        }

        BacklogResponse response = new BacklogResponse();
        response.setWarehouseId(warehouse.getId());
        response.setArrived(arrived.size());
        response.setSorted(sorted.size());
        response.setWaiting(waiting);
        return response;
    }

    private DockScan latestScan(String trackingNo) {
        List<DockScan> scans = dockScanMapper.selectList(
                new LambdaQueryWrapper<DockScan>()
                        .eq(DockScan::getTrackingNo, trackingNo)
                        .orderByDesc(DockScan::getId)
                        .last("LIMIT 1"));
        return scans.isEmpty() ? null : scans.get(0);
    }

    private Warehouse requireWarehouse(Long warehouseId) {
        if (warehouseId != null) {
            Warehouse warehouse = warehouseMapper.selectById(warehouseId);
            if (warehouse == null) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown warehouse");
            }
            return warehouse;
        }
        Warehouse warehouse = warehouseMapper.selectOne(
                new LambdaQueryWrapper<Warehouse>().eq(Warehouse::getCode, "WH-1"));
        if (warehouse == null) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Warehouse WH-1 is missing");
        }
        return warehouse;
    }

    private void assertSameOrganization(Long callerOrg, Long recordOrg) {
        if (callerOrg != null && recordOrg != null && !callerOrg.equals(recordOrg)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
    }

    private WarehouseResponse toResponse(Warehouse warehouse) {
        WarehouseResponse response = new WarehouseResponse();
        response.setId(warehouse.getId());
        response.setCode(warehouse.getCode());
        response.setOrganizationId(warehouse.getOrganizationId());
        response.setBranchId(warehouse.getBranchId());
        response.setName(warehouse.getName());
        response.setAddress(warehouse.getAddress());
        return response;
    }
}