package com.deego.routing_service.controller;

import com.deego.routing_service.client.ActivityLog;
import com.deego.routing_service.dto.ActualStopRequest;
import com.deego.routing_service.dto.CreateProposalRequest;
import com.deego.routing_service.dto.CreateRouteRequest;
import com.deego.routing_service.dto.MapResponse;
import com.deego.routing_service.dto.MostPendingResponse;
import com.deego.routing_service.dto.ProposalResponse;
import com.deego.routing_service.dto.RouteLoadResponse;
import com.deego.routing_service.dto.RouteResponse;
import com.deego.routing_service.dto.StopSummaryResponse;
import com.deego.routing_service.service.RoutingService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/routes")
public class RoutingController {

    private final RoutingService routingService;
    private final ActivityLog activityLog;

    public RoutingController(RoutingService routingService, ActivityLog activityLog) {
        this.routingService = routingService;
        this.activityLog = activityLog;
    }

    @PostMapping
    public RouteResponse create(
            @Valid @RequestBody CreateRouteRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        RouteResponse response = routingService.create(request, organizationId, branchId, teamRole);
        activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                "CREATE_ROUTE", "ROUTE", String.valueOf(response.getId()), "Created route " + response.getId());
        return response;
    }

    @GetMapping
    public List<RouteResponse> list(
            @RequestParam(required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long callerBranch,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return routingService.list(branchId, teamRole, callerBranch, organizationId);
    }

    @GetMapping("/load")
    public RouteLoadResponse load(@RequestParam Long courierId, @RequestParam LocalDate serviceDate) {
        return routingService.load(courierId, serviceDate);
    }

    @GetMapping("/summary")
    public StopSummaryResponse stopSummary(@RequestParam LocalDate day) {
        return routingService.stopSummary(day);
    }

    @GetMapping("/pending")
    public MostPendingResponse mostPending(@RequestParam LocalDate day) {
        return routingService.mostPending(day);
    }

    @PostMapping("/stops/actual")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markActual(@Valid @RequestBody ActualStopRequest request) {
        routingService.markActual(request);
    }

    @GetMapping("/{id}/map")
    public MapResponse map(
            @PathVariable Long id,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return routingService.map(id, teamRole, branchId, organizationId);
    }

    @PostMapping("/proposals")
    public ProposalResponse propose(
            @Valid @RequestBody CreateProposalRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return routingService.propose(request, organizationId, branchId, teamRole);
    }

    @GetMapping("/proposals/{id}")
    public ProposalResponse proposal(
            @PathVariable Long id,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        return routingService.proposal(id, teamRole, branchId, organizationId);
    }

    @PostMapping("/proposals/{id}/apply")
    public ProposalResponse apply(
            @PathVariable Long id,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        ProposalResponse response = routingService.apply(id, teamRole, branchId, organizationId);
        activityLog.record(response.getOrganizationId(), response.getBranchId(), userId, teamRole,
                "APPLY_PROPOSAL", "ROUTE", String.valueOf(response.getId()), "Applied proposal " + response.getId());
        return response;
    }
}
