package com.deego.ai_agent_service.controller;

import com.deego.ai_agent_service.dto.ApplyPlanRequest;
import com.deego.ai_agent_service.dto.CreatePlanRequest;
import com.deego.ai_agent_service.dto.DecidePlanRequest;
import com.deego.ai_agent_service.dto.PlanResponse;
import com.deego.ai_agent_service.dto.RevisePlanRequest;
import com.deego.ai_agent_service.service.PlanService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/plans")
public class PlanController {

    private final PlanService planService;

    public PlanController(PlanService planService) {
        this.planService = planService;
    }

    @PostMapping
    public PlanResponse draft(@Valid @RequestBody CreatePlanRequest request) {
        return planService.draft(request);
    }

    @GetMapping("/{id}")
    public PlanResponse plan(@PathVariable Long id) {
        return planService.plan(id);
    }

    @PostMapping("/{id}/approve")
    public PlanResponse approve(@PathVariable Long id, @RequestBody(required = false) DecidePlanRequest request) {
        return planService.approve(id, request);
    }

    @PostMapping("/{id}/reject")
    public PlanResponse reject(@PathVariable Long id, @RequestBody(required = false) DecidePlanRequest request) {
        return planService.reject(id, request);
    }

    @PostMapping("/{id}/revise")
    public PlanResponse revise(@PathVariable Long id, @Valid @RequestBody RevisePlanRequest request) {
        return planService.revise(id, request.getTrackingNos());
    }

    @PostMapping("/{id}/apply")
    public PlanResponse apply(@PathVariable Long id, @Valid @RequestBody ApplyPlanRequest request) {
        return planService.apply(id, request);
    }

    @PostMapping("/incidents/{incidentId}/finish")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void finish(@PathVariable Long incidentId) {
        planService.restoreDelayedParcels(incidentId);
        planService.closeIncident(incidentId);
    }
}