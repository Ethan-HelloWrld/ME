package com.deego.warehouse_service.controller;

import com.deego.warehouse_service.dto.ArriveRequest;
import com.deego.warehouse_service.dto.ArriveResponse;
import com.deego.warehouse_service.dto.BacklogResponse;
import com.deego.warehouse_service.dto.FlowResponse;
import com.deego.warehouse_service.dto.OpenWarehouseRequest;
import com.deego.warehouse_service.dto.ParcelResponse;
import com.deego.warehouse_service.dto.SortRequest;
import com.deego.warehouse_service.dto.SortResponse;
import com.deego.warehouse_service.dto.WarehouseResponse;
import com.deego.warehouse_service.service.WarehouseService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/warehouse")
public class WarehouseController {

    private final WarehouseService warehouseService;

    public WarehouseController(WarehouseService warehouseService) {
        this.warehouseService = warehouseService;
    }

    @PostMapping
    public WarehouseResponse open(
            @Valid @RequestBody OpenWarehouseRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return warehouseService.open(request, organizationId, branchId, teamRole);
    }

    @GetMapping
    public List<WarehouseResponse> list(
            @RequestParam(required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long callerBranch,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return warehouseService.list(branchId, teamRole, callerBranch, organizationId);
    }

    @PostMapping("/arrivals")
    public ArriveResponse arrive(
            @Valid @RequestBody ArriveRequest request,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return warehouseService.arrive(request, branchId, teamRole);
    }

    @PostMapping("/sorts")
    public SortResponse sort(
            @Valid @RequestBody SortRequest request,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return warehouseService.sort(request, branchId, teamRole);
    }

    @GetMapping("/parcels/{trackingNo}")
    public ParcelResponse parcel(
            @PathVariable String trackingNo,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return warehouseService.parcel(trackingNo, teamRole, branchId, organizationId);
    }

    @GetMapping("/backlog")
    public BacklogResponse backlog(
            @RequestParam(required = false) Long warehouseId,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return warehouseService.backlog(warehouseId, teamRole, branchId, organizationId);
    }

    @GetMapping("/flow")
    public FlowResponse flow(
            @RequestParam LocalDate day,
            @RequestParam(required = false) Long warehouseId,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return warehouseService.flow(day, warehouseId, teamRole, branchId, organizationId);
    }
}