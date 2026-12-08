package com.deego.warehouse_service.controller;

import com.deego.warehouse_service.dto.ArriveRequest;
import com.deego.warehouse_service.dto.ArriveResponse;
import com.deego.warehouse_service.dto.BacklogResponse;
import com.deego.warehouse_service.dto.OpenWarehouseRequest;
import com.deego.warehouse_service.dto.ParcelResponse;
import com.deego.warehouse_service.dto.SortRequest;
import com.deego.warehouse_service.dto.SortResponse;
import com.deego.warehouse_service.dto.WarehouseResponse;
import com.deego.warehouse_service.service.WarehouseService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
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
    public WarehouseResponse open(@Valid @RequestBody OpenWarehouseRequest request) {
        return warehouseService.open(request);
    }

    @PostMapping("/arrivals")
    public ArriveResponse arrive(@Valid @RequestBody ArriveRequest request) {
        return warehouseService.arrive(request);
    }

    @PostMapping("/sorts")
    public SortResponse sort(@Valid @RequestBody SortRequest request) {
        return warehouseService.sort(request);
    }

    @GetMapping("/parcels/{trackingNo}")
    public ParcelResponse parcel(@PathVariable String trackingNo) {
        return warehouseService.parcel(trackingNo);
    }

    @GetMapping("/backlog")
    public BacklogResponse backlog(@RequestParam(required = false) Long warehouseId) {
        return warehouseService.backlog(warehouseId);
    }
}