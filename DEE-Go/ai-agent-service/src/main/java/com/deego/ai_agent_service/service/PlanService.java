package com.deego.ai_agent_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.ai_agent_service.domain.DelayPlan;
import com.deego.ai_agent_service.dto.ApplyPlanRequest;
import com.deego.ai_agent_service.dto.CreatePlanRequest;
import com.deego.ai_agent_service.dto.DecidePlanRequest;
import com.deego.ai_agent_service.dto.DraftMessage;
import com.deego.ai_agent_service.dto.PlanResponse;
import com.deego.ai_agent_service.dto.RankedParcel;
import com.deego.ai_agent_service.mapper.DelayPlanMapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PlanService {

    private static final Set<String> REASONS = Set.of("BREAKDOWN", "TRAFFIC", "OTHER");

    private final DelayPlanMapper delayPlanMapper;
    private final ObjectMapper objectMapper;
    private final RestClient http;
    private final String routingUrl;

    public PlanService(DelayPlanMapper delayPlanMapper,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder,
            @Value("${routing.service-url:http://localhost:8086}") String routingUrl) {
        this.delayPlanMapper = delayPlanMapper;
        this.objectMapper = objectMapper;
        this.http = restClientBuilder.build();
        this.routingUrl = routingUrl;
    }

    @Transactional
    public PlanResponse draft(CreatePlanRequest request) {
        String reason = request.getReason().trim().toUpperCase();
        if (!REASONS.contains(reason)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Reason must be BREAKDOWN, TRAFFIC, or OTHER");
        }
        List<String> trackingNos = cleanTrackingNos(request.getTrackingNos());
        DelayPlan open = openPlan(request.getIncidentId());
        if (open != null) {
            return toResponse(open);
        }
        List<RankedParcel> ranked = new ArrayList<>();
        List<DraftMessage> drafts = new ArrayList<>();
        int rank = 1;
        for (String trackingNo : trackingNos) {
            RankedParcel parcel = new RankedParcel();
            parcel.setTrackingNo(trackingNo);
            parcel.setRank(rank++);
            ranked.add(parcel);
            DraftMessage message = new DraftMessage();
            message.setTrackingNo(trackingNo);
            message.setChannel("WS");
            message.setBody("Parcel " + trackingNo + " is delayed (" + reason
                    + "). A manager still has to approve a new plan.");
            drafts.add(message);
        }
        DelayPlan plan = new DelayPlan();
        plan.setIncidentId(request.getIncidentId());
        plan.setStatus("PENDING");
        plan.setRankedParcelsJson(writeJson(ranked));
        plan.setDraftMessagesJson(writeJson(drafts));
        delayPlanMapper.insert(plan);
        return toResponse(delayPlanMapper.selectById(plan.getId()));
    }

    public PlanResponse plan(Long id) {
        return toResponse(require(id));
    }

    @Transactional
    public PlanResponse approve(Long id, DecidePlanRequest request) {
        return decide(id, "APPROVED", request);
    }

    @Transactional
    public PlanResponse reject(Long id, DecidePlanRequest request) {
        return decide(id, "REJECTED", request);
    }

    public PlanResponse apply(Long id, ApplyPlanRequest request) {
        DelayPlan plan = require(id);
        if (!"APPROVED".equals(plan.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Plan is " + plan.getStatus().toLowerCase());
        }
        if (plan.getProposedRouteId() != null) {
            return toResponse(plan);
        }
        List<String> trackingNos = trackingNos(plan);
        Map<String, Object> proposal = post(routingUrl + "/routes/proposals", Map.of(
                "delayPlanId", plan.getId(),
                "courierId", request.getCourierId(),
                "serviceDate", request.getServiceDate().toString(),
                "trackingNos", trackingNos));
        Map<String, Object> applied = post(
                routingUrl + "/routes/proposals/" + asLong(proposal.get("id")) + "/apply",
                null);
        plan.setProposedRouteId(asLong(applied.get("routeId")));
        delayPlanMapper.updateById(plan);
        return toResponse(plan);
    }

    private PlanResponse decide(Long id, String nextStatus, DecidePlanRequest request) {
        DelayPlan plan = require(id);
        if (nextStatus.equals(plan.getStatus())) {
            return toResponse(plan);
        }
        if (!"PENDING".equals(plan.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Plan is already " + plan.getStatus().toLowerCase());
        }
        plan.setStatus(nextStatus);
        plan.setDecidedAt(LocalDateTime.now());
        plan.setDecidedByUserId(request == null ? null : request.getDecidedByUserId());
        delayPlanMapper.updateById(plan);
        return toResponse(plan);
    }

    private List<String> cleanTrackingNos(List<String> raw) {
        if (raw == null || raw.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A plan needs at least one parcel");
        }
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        for (String value : raw) {
            if (value == null || value.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A tracking number is blank");
            }
            String trackingNo = value.trim();
            if (!seen.add(trackingNo)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tracking number is repeated");
            }
        }
        return new ArrayList<>(seen);
    }

    private List<String> trackingNos(DelayPlan plan) {
        List<RankedParcel> ranked;
        try {
            ranked = objectMapper.readValue(plan.getRankedParcelsJson(), new TypeReference<List<RankedParcel>>() {
            });
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored plan is unreadable");
        }
        ranked.sort(Comparator.comparingInt(RankedParcel::getRank));
        List<String> trackingNos = new ArrayList<>();
        for (RankedParcel parcel : ranked) {
            trackingNos.add(parcel.getTrackingNo());
        }
        return trackingNos;
    }

    private DelayPlan openPlan(Long incidentId) {
        List<DelayPlan> rows = delayPlanMapper.selectList(
                new LambdaQueryWrapper<DelayPlan>()
                        .eq(DelayPlan::getIncidentId, incidentId)
                        .eq(DelayPlan::getStatus, "PENDING")
                        .orderByDesc(DelayPlan::getId)
                        .last("LIMIT 1"));
        return rows.isEmpty() ? null : rows.get(0);
    }

    private DelayPlan require(Long id) {
        DelayPlan plan = delayPlanMapper.selectById(id);
        if (plan == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown plan");
        }
        return plan;
    }

    private Map<String, Object> post(String url, Object body) {
        RestClient.RequestBodySpec spec = http.post()
                .uri(url)
                .contentType(MediaType.APPLICATION_JSON);
        if (body != null) {
            spec = spec.body(body);
        }
        Map<String, Object> response = spec.retrieve()
                .body(new ParameterizedTypeReference<Map<String, Object>>() {
                });
        if (response == null) {
            throw new IllegalStateException("Empty response from " + url);
        }
        return response;
    }

    private long asLong(Object value) {
        if (value instanceof Number number) {
            return number.longValue();
        }
        throw new IllegalStateException("Missing id");
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Plan could not be stored");
        }
    }

    private PlanResponse toResponse(DelayPlan plan) {
        PlanResponse response = new PlanResponse();
        response.setId(plan.getId());
        response.setIncidentId(plan.getIncidentId());
        response.setStatus(plan.getStatus());
        response.setProposedRouteId(plan.getProposedRouteId());
        response.setCreatedAt(plan.getCreatedAt());
        response.setDecidedAt(plan.getDecidedAt());
        response.setDecidedByUserId(plan.getDecidedByUserId());
        try {
            response.setRankedParcels(objectMapper.readValue(
                    plan.getRankedParcelsJson(), new TypeReference<List<RankedParcel>>() {
                    }));
            if (plan.getDraftMessagesJson() == null) {
                response.setDraftMessages(List.of());
            } else {
                response.setDraftMessages(objectMapper.readValue(
                        plan.getDraftMessagesJson(), new TypeReference<List<DraftMessage>>() {
                        }));
            }
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored plan is unreadable");
        }
        return response;
    }
}