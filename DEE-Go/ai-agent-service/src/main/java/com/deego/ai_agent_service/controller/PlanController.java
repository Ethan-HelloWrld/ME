package com.deego.ai_agent_service.controller;

import com.deego.ai_agent_service.client.ActivityLog;
import com.deego.ai_agent_service.dto.ApplyPlanRequest;
import com.deego.ai_agent_service.dto.CreatePlanRequest;
import com.deego.ai_agent_service.dto.DecidePlanRequest;
import com.deego.ai_agent_service.dto.PlanResponse;
import com.deego.ai_agent_service.dto.RevisePlanRequest;
import com.deego.ai_agent_service.service.PlanService;
import com.deego.ai_agent_service.service.PlanScope;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/plans")
public class PlanController {

    private final PlanService planService;
    private final ActivityLog activityLog;
    private final PlanScope scope;

    public PlanController(PlanService planService, ActivityLog activityLog, PlanScope scope) {
        this.planService = planService;
        this.activityLog = activityLog;
        this.scope = scope;
    }

    @PostMapping
    public PlanResponse draft(
            @Valid @RequestBody CreatePlanRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        scope.check(request.getIncidentId(), request.getTrackingNos(), organizationId, branchId, teamRole, true);
        PlanResponse response = planService.draft(request);
        activityLog.record(organizationId, branchId, userId, teamRole,
                "CREATE_PLAN", "PLAN", String.valueOf(response.getId()),
                "Drafted a plan for incident " + response.getIncidentId());
        return response;
    }

    @GetMapping("/{id}")
    public PlanResponse plan(@PathVariable Long id,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        PlanResponse response = planService.plan(id);
        scope.plan(response, organizationId, branchId, teamRole, false);
        return response;
    }

    @PostMapping("/{id}/approve")
    public PlanResponse approve(
            @PathVariable Long id,
            @RequestBody(required = false) DecidePlanRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        scope.plan(planService.plan(id), organizationId, branchId, teamRole, true);
        if (request == null && userId != null) request = new DecidePlanRequest();
        if (request != null && userId != null) request.setDecidedByUserId(userId);
        PlanResponse response = planService.approve(id, request);
        activityLog.record(organizationId, branchId, userId, teamRole,
                "APPROVE_PLAN", "PLAN", String.valueOf(response.getId()), "Approved plan " + response.getId());
        return response;
    }

    @PostMapping("/{id}/reject")
    public PlanResponse reject(
            @PathVariable Long id,
            @RequestBody(required = false) DecidePlanRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        scope.plan(planService.plan(id), organizationId, branchId, teamRole, true);
        if (request != null && userId != null) request.setDecidedByUserId(userId);
        PlanResponse response = planService.reject(id, request);
        activityLog.record(organizationId, branchId, userId, teamRole,
                "REJECT_PLAN", "PLAN", String.valueOf(response.getId()), "Rejected plan " + response.getId());
        return response;
    }

    @PostMapping("/{id}/revise")
    public PlanResponse revise(
            @PathVariable Long id,
            @Valid @RequestBody RevisePlanRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        scope.plan(planService.plan(id), organizationId, branchId, teamRole, true);
        scope.check(planService.plan(id).getIncidentId(), request.getTrackingNos(), organizationId, branchId, teamRole, true);
        PlanResponse response = planService.revise(id, request.getTrackingNos());
        activityLog.record(organizationId, branchId, userId, teamRole,
                "REVISE_PLAN", "PLAN", String.valueOf(response.getId()), "Revised plan " + response.getId());
        return response;
    }

    @PostMapping("/{id}/apply")
    public PlanResponse apply(
            @PathVariable Long id,
            @Valid @RequestBody ApplyPlanRequest request,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole,
            @RequestHeader(value = "X-Deego-User-Id", required = false) Long userId) {
        scope.plan(planService.plan(id), organizationId, branchId, teamRole, true);
        PlanResponse response = planService.apply(id, request);
        activityLog.record(organizationId, branchId, userId, teamRole,
                "APPLY_PLAN", "PLAN", String.valueOf(response.getId()), "Applied plan " + response.getId());
        return response;
    }

    @PostMapping("/incidents/{incidentId}/finish")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void finish(@PathVariable Long incidentId,
            @RequestHeader(value = "X-Deego-Organization-Id", required = false) Long organizationId,
            @RequestHeader(value = "X-Deego-Branch-Id", required = false) Long branchId,
            @RequestHeader(value = "X-Deego-Team-Role", required = false) String teamRole) {
        scope.check(incidentId, java.util.List.of(), organizationId, branchId, teamRole, true);
        planService.restoreDelayedParcels(incidentId);
        planService.closeIncident(incidentId);
    }
}
