package com.deego.fleet_service.controller;

import com.deego.fleet_service.dto.CourierResponse;
import com.deego.fleet_service.dto.CreateCourierRequest;
import com.deego.fleet_service.dto.CreateVehicleRequest;
import com.deego.fleet_service.dto.LocationRequest;
import com.deego.fleet_service.dto.LocationResponse;
import com.deego.fleet_service.dto.ShiftResponse;
import com.deego.fleet_service.dto.StartShiftRequest;
import com.deego.fleet_service.dto.VehicleResponse;
import com.deego.fleet_service.service.FleetService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/fleet")
public class FleetController {

    private final FleetService fleetService;

    public FleetController(FleetService fleetService) {
        this.fleetService = fleetService;
    }

    @PostMapping("/couriers")
    public CourierResponse openCourier(@Valid @RequestBody CreateCourierRequest request) {
        return fleetService.openCourier(request);
    }

    @PostMapping("/vehicles")
    public VehicleResponse openVehicle(@Valid @RequestBody CreateVehicleRequest request) {
        return fleetService.openVehicle(request);
    }

    @PostMapping("/shifts")
    public ShiftResponse startShift(@Valid @RequestBody StartShiftRequest request) {
        return fleetService.startShift(request);
    }

    @PostMapping("/couriers/{id}/location")
    public LocationResponse saveLocation(@PathVariable Long id, @Valid @RequestBody LocationRequest request) {
        return fleetService.saveLocation(id, request);
    }

    @GetMapping("/couriers/{id}/location")
    public LocationResponse location(@PathVariable Long id) {
        return fleetService.location(id);
    }
}