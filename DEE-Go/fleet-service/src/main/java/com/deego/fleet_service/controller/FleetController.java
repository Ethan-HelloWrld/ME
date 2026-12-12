package com.deego.fleet_service.controller;

import com.deego.fleet_service.client.ActivityLog;
import com.deego.fleet_service.dto.CourierResponse;
import com.deego.fleet_service.dto.CreateCourierRequest;
import com.deego.fleet_service.dto.CreateVehicleRequest;
import com.deego.fleet_service.dto.DelayResponse;
import com.deego.fleet_service.dto.DelaySummaryResponse;
import com.deego.fleet_service.dto.VanLoadResponse;
import com.deego.fleet_service.dto.LocationRequest;
import com.deego.fleet_service.dto.LocationResponse;
import com.deego.fleet_service.dto.RelocateCourierRequest;
import com.deego.fleet_service.dto.ReportDelayRequest;
import com.deego.fleet_service.dto.ShiftResponse;
import com.deego.fleet_service.dto.StartShiftRequest;
import com.deego.fleet_service.dto.VehicleResponse;
import com.deego.fleet_service.service.FleetService;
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
@RequestMapping("/fleet")
public class FleetController {

    private final FleetService fleetService;
    private final ActivityLog activityLog;

    public FleetController(FleetService fleetService, ActivityLog activityLog) {
        this.fleetService = fleetService;
        this.activityLog = activityLog;
    }

    @PostMapping("/couriers")
    public CourierResponse openCourier(
            @Valid @RequestBody CreateCourierRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return fleetService.openCourier(request, organizationId, branchId, teamRole);
    }

    @PostMapping("/couriers/relocate")
    public CourierResponse relocateCourier(
            @Valid @RequestBody RelocateCourierRequest request,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return fleetService.relocateCourier(
                request.getUserId(), request.getOrganizationId(), request.getBranchId(), teamRole);
    }

    @GetMapping("/couriers")
    public List<CourierResponse> couriers(
            @RequestParam(required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long callerBranch,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return fleetService.list(branchId, teamRole, callerBranch, organizationId);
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

    @GetMapping("/couriers/{id}/trail")
    public List<LocationResponse> trail(@PathVariable Long id) {
        return fleetService.trail(id);
    }

    @GetMapping("/couriers/{id}/load")
    public VanLoadResponse vanLoad(@PathVariable Long id) {
        return fleetService.vanLoad(id);
    }

    @PostMapping("/delays")
    public DelayResponse reportDelay(
            @Valid @RequestBody ReportDelayRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        DelayResponse response = fleetService.reportDelay(request, organizationId, branchId, teamRole);
        activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                "REPORT_DELAY", "DELAY", String.valueOf(response.getId()), "Reported " + response.getReason());
        return response;
    }

    @GetMapping("/delays/{id}")
    public DelayResponse delay(
            @PathVariable Long id,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return fleetService.delay(id, teamRole, branchId, organizationId);
    }

    @GetMapping("/delays")
    public List<DelayResponse> delays(
            @RequestParam(required = false) Long vehicleId,
            @RequestParam(required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long callerBranch,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return fleetService.delays(vehicleId, branchId, teamRole, callerBranch, organizationId);
    }

    @GetMapping("/delay-summary")
    public DelaySummaryResponse delaySummary(
            @RequestParam LocalDate day,
            @RequestParam(required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long callerBranch,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return fleetService.delaySummary(day, branchId, teamRole, callerBranch, organizationId);
    }

    @PostMapping("/delays/{id}/clear")
    public DelayResponse clearDelay(
            @PathVariable Long id,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        DelayResponse response = fleetService.clearDelay(id, teamRole, branchId, organizationId);
        activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                "CLEAR_DELAY", "DELAY", String.valueOf(response.getId()), "Cleared delay " + response.getId());
        fleetService.finishIncident(id);
        return response;
    }
}