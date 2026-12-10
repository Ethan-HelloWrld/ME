package com.deego.ai_agent_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.ai_agent_service.domain.DelayPlan;
import com.deego.ai_agent_service.domain.IncidentClose;
import com.deego.ai_agent_service.dto.ApplyPlanRequest;
import com.deego.ai_agent_service.dto.CreatePlanRequest;
import com.deego.ai_agent_service.dto.DecidePlanRequest;
import com.deego.ai_agent_service.dto.DraftMessage;
import com.deego.ai_agent_service.dto.PlanResponse;
import com.deego.ai_agent_service.dto.RankedParcel;
import com.deego.ai_agent_service.mapper.DelayPlanMapper;
import com.deego.ai_agent_service.mapper.IncidentCloseMapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Service
public class PlanService {

    private static final Logger log = LoggerFactory.getLogger(PlanService.class);
    private static final Set<String> REASONS = Set.of("BREAKDOWN", "TRAFFIC", "OTHER");
    private static final int SUGGESTION_LIMIT = 3;

    private final DelayPlanMapper delayPlanMapper;
    private final IncidentCloseMapper incidentCloseMapper;
    private final ObjectMapper objectMapper;
    private final RestClient http;
    private final String routingUrl;
    private final String shipmentUrl;
    private final String trackingUrl;
    private final String notificationUrl;

    public PlanService(DelayPlanMapper delayPlanMapper,
            IncidentCloseMapper incidentCloseMapper,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder,
            @Value("${routing.service-url:http://localhost:8086}") String routingUrl,
            @Value("${shipment.service-url:http://localhost:8082}") String shipmentUrl,
            @Value("${tracking.service-url:http://localhost:8083}") String trackingUrl,
            @Value("${notification.service-url:http://localhost:8087}") String notificationUrl) {
        this.delayPlanMapper = delayPlanMapper;
        this.incidentCloseMapper = incidentCloseMapper;
        this.objectMapper = objectMapper;
        this.http = restClientBuilder.build();
        this.routingUrl = routingUrl;
        this.shipmentUrl = shipmentUrl;
        this.trackingUrl = trackingUrl;
        this.notificationUrl = notificationUrl;
    }

    @Transactional
    public PlanResponse draft(CreatePlanRequest request) {
        String reason = request.getReason().trim().toUpperCase();
        if (!REASONS.contains(reason)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Reason must be BREAKDOWN, TRAFFIC, or OTHER");
        }
        List<String> trackingNos = cleanTrackingNos(request.getTrackingNos());
        requireOpenIncident(request.getIncidentId());
        DelayPlan open = openPlan(request.getIncidentId());
        if (Boolean.TRUE.equals(request.getManual())) {
            if (open != null) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "A suggestion is still pending");
            }
            return storePlan(request.getIncidentId(), trackingNos, reason, "MANUAL");
        }
        if (open != null) {
            return toResponse(open);
        }
        return storePlan(request.getIncidentId(), trackingNos, reason, "SUGGESTED");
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
        DelayPlan plan = require(id);
        if ("REJECTED".equals(plan.getStatus())) {
            return toResponse(plan);
        }
        if (!"PENDING".equals(plan.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Plan is already " + plan.getStatus().toLowerCase());
        }
        if (request == null || request.getAnotherSuggestion() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Say whether you want another suggestion");
        }
        if (Boolean.TRUE.equals(request.getAnotherSuggestion())) {
            return suggestAgain(plan, request);
        }
        return decide(id, "REJECTED", request);
    }

    @Transactional
    public PlanResponse revise(Long id, List<String> trackingNos) {
        DelayPlan plan = require(id);
        if (!"PENDING".equals(plan.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Plan is already " + plan.getStatus().toLowerCase());
        }
        requireOpenIncident(plan.getIncidentId());
        List<String> clean = cleanTrackingNos(trackingNos);
        plan.setRankedParcelsJson(writeJson(rank(clean)));
        plan.setSuggestionsJson("[]");
        plan.setSource("MANUAL");
        plan.setDraftMessagesJson(writeJson(drafts(clean, null)));
        delayPlanMapper.updateById(plan);
        return toResponse(plan);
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
        if (trackingNos.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Choose a suggestion");
        }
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

    public void restoreDelayedParcels(Long incidentId) {
        if (incidentCloseMapper.selectById(incidentId) != null) {
            return;
        }
        for (String trackingNo : appliedTrackingNos(incidentId)) {
            restoreParcel(trackingNo);
        }
    }

    @Transactional
    public void closeIncident(Long incidentId) {
        if (incidentCloseMapper.selectById(incidentId) != null) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        List<DelayPlan> plans = delayPlanMapper.selectList(
                new LambdaQueryWrapper<DelayPlan>().eq(DelayPlan::getIncidentId, incidentId));
        for (DelayPlan plan : plans) {
            if (plan.getProposedRouteId() == null) {
                if (!"REJECTED".equals(plan.getStatus())) {
                    plan.setStatus("REJECTED");
                    plan.setDecidedAt(now);
                    delayPlanMapper.updateById(plan);
                }
            } else if (plan.getRestoredAt() == null) {
                plan.setRestoredAt(now);
                delayPlanMapper.updateById(plan);
            }
        }
        IncidentClose closed = new IncidentClose();
        closed.setIncidentId(incidentId);
        closed.setClosedAt(now);
        incidentCloseMapper.insert(closed);
    }

    private PlanResponse suggestAgain(DelayPlan plan, DecidePlanRequest request) {
        List<String> parcels = parcelOrder(plan);
        List<List<String>> fresh = otherOrders(parcels, usedOrders(plan.getIncidentId()));
        if (fresh.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No other stop order is left");
        }
        plan.setStatus("REJECTED");
        plan.setDecidedAt(LocalDateTime.now());
        plan.setDecidedByUserId(request.getDecidedByUserId());
        delayPlanMapper.updateById(plan);
        List<List<RankedParcel>> suggestions = new ArrayList<>();
        for (List<String> order : fresh) {
            suggestions.add(rank(order));
        }
        DelayPlan next = new DelayPlan();
        next.setIncidentId(plan.getIncidentId());
        next.setStatus("PENDING");
        next.setSource("SUGGESTED");
        next.setRankedParcelsJson("[]");
        next.setSuggestionsJson(writeJson(suggestions));
        next.setDraftMessagesJson(writeJson(drafts(parcels, null)));
        delayPlanMapper.insert(next);
        return toResponse(delayPlanMapper.selectById(next.getId()));
    }

    private PlanResponse storePlan(Long incidentId, List<String> trackingNos, String reason, String source) {
        DelayPlan plan = new DelayPlan();
        plan.setIncidentId(incidentId);
        plan.setStatus("PENDING");
        plan.setSource(source);
        plan.setRankedParcelsJson(writeJson(rank(trackingNos)));
        plan.setSuggestionsJson("[]");
        plan.setDraftMessagesJson(writeJson(drafts(trackingNos, reason)));
        delayPlanMapper.insert(plan);
        return toResponse(delayPlanMapper.selectById(plan.getId()));
    }

    private PlanResponse decide(Long id, String nextStatus, DecidePlanRequest request) {
        DelayPlan plan = require(id);
        if (nextStatus.equals(plan.getStatus())) {
            return toResponse(plan);
        }
        if (!"PENDING".equals(plan.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Plan is already " + plan.getStatus().toLowerCase());
        }
        if ("APPROVED".equals(nextStatus)) {
            selectSuggestion(plan, request);
        }
        plan.setStatus(nextStatus);
        plan.setDecidedAt(LocalDateTime.now());
        plan.setDecidedByUserId(request == null ? null : request.getDecidedByUserId());
        delayPlanMapper.updateById(plan);
        return toResponse(plan);
    }

    private void selectSuggestion(DelayPlan plan, DecidePlanRequest request) {
        List<List<RankedParcel>> suggestions = readSuggestions(plan);
        if (suggestions.isEmpty()) {
            return;
        }
        if (suggestions.size() == 1 && (request == null || request.getSuggestionIndex() == null)) {
            plan.setRankedParcelsJson(writeJson(suggestions.get(0)));
            plan.setSelectedSuggestion(0);
            return;
        }
        if (request == null || request.getSuggestionIndex() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a suggestion");
        }
        int index = request.getSuggestionIndex();
        if (index < 0 || index >= suggestions.size()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown suggestion");
        }
        plan.setRankedParcelsJson(writeJson(suggestions.get(index)));
        plan.setSelectedSuggestion(index);
    }

    private void requireOpenIncident(Long incidentId) {
        if (incidentCloseMapper.selectById(incidentId) != null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Incident is closed");
        }
    }

    private List<String> appliedTrackingNos(Long incidentId) {
        List<DelayPlan> plans = delayPlanMapper.selectList(
                new LambdaQueryWrapper<DelayPlan>().eq(DelayPlan::getIncidentId, incidentId));
        LinkedHashSet<String> trackingNos = new LinkedHashSet<>();
        for (DelayPlan plan : plans) {
            if (plan.getProposedRouteId() == null || plan.getRestoredAt() != null) {
                continue;
            }
            trackingNos.addAll(trackingNos(plan));
        }
        return new ArrayList<>(trackingNos);
    }

    private void restoreParcel(String trackingNo) {
        String status = shipmentStatus(trackingNo);
        if (!"DELAYED".equals(status)) {
            return;
        }
        try {
            post(trackingUrl + "/tracking/events", Map.of(
                    "trackingNo", trackingNo,
                    "eventType", "OUT_FOR_DELIVERY",
                    "actorType", "SYSTEM"));
            post(notificationUrl + "/notifications", Map.of(
                    "channel", "WS",
                    "target", trackingNo,
                    "templateKey", "DELAY_CLEARED",
                    "payloadJson", objectMapper.writeValueAsString(Map.of("trackingNo", trackingNo))));
        } catch (Exception ex) {
            log.warn("Could not put {} back on the way: {}", trackingNo, ex.toString());
        }
    }

    private String shipmentStatus(String trackingNo) {
        try {
            Map<String, Object> body = http.get()
                    .uri(shipmentUrl + "/shipments/" + trackingNo)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {
                    });
            Object status = body == null ? null : body.get("status");
            return status == null ? null : status.toString();
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) {
                return null;
            }
            log.warn("Could not read shipment {}: {}", trackingNo, ex.toString());
            return null;
        } catch (RuntimeException ex) {
            log.warn("Could not read shipment {}: {}", trackingNo, ex.toString());
            return null;
        }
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

    private List<RankedParcel> rank(List<String> trackingNos) {
        List<RankedParcel> ranked = new ArrayList<>();
        int position = 1;
        for (String trackingNo : trackingNos) {
            RankedParcel parcel = new RankedParcel();
            parcel.setTrackingNo(trackingNo);
            parcel.setRank(position++);
            ranked.add(parcel);
        }
        return ranked;
    }

    private List<DraftMessage> drafts(List<String> trackingNos, String reason) {
        List<DraftMessage> drafts = new ArrayList<>();
        String why = reason == null || reason.isBlank() ? "" : " (" + reason + ")";
        for (String trackingNo : trackingNos) {
            DraftMessage message = new DraftMessage();
            message.setTrackingNo(trackingNo);
            message.setChannel("WS");
            message.setBody("Parcel " + trackingNo + " is delayed" + why
                    + ". A manager still has to approve a new plan.");
            drafts.add(message);
        }
        return drafts;
    }

    private List<String> parcelOrder(DelayPlan plan) {
        List<String> ranked = trackingNos(plan);
        if (!ranked.isEmpty()) {
            return ranked;
        }
        List<List<RankedParcel>> suggestions = readSuggestions(plan);
        if (suggestions.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored plan is unreadable");
        }
        return orderOf(suggestions.get(0));
    }

    private Set<List<String>> usedOrders(Long incidentId) {
        List<DelayPlan> rows = delayPlanMapper.selectList(
                new LambdaQueryWrapper<DelayPlan>().eq(DelayPlan::getIncidentId, incidentId));
        Set<List<String>> used = new HashSet<>();
        for (DelayPlan row : rows) {
            List<String> ranked = trackingNos(row);
            if (!ranked.isEmpty()) {
                used.add(List.copyOf(ranked));
            }
            for (List<RankedParcel> suggestion : readSuggestions(row)) {
                List<String> order = orderOf(suggestion);
                if (!order.isEmpty()) {
                    used.add(List.copyOf(order));
                }
            }
        }
        return used;
    }

    private List<List<String>> otherOrders(List<String> parcels, Set<List<String>> used) {
        List<List<String>> found = new ArrayList<>();
        permute(new ArrayList<>(parcels), 0, found, used);
        return found;
    }

    private void permute(List<String> items, int start, List<List<String>> found, Set<List<String>> used) {
        if (found.size() == SUGGESTION_LIMIT) {
            return;
        }
        if (start == items.size()) {
            List<String> order = List.copyOf(items);
            if (!used.contains(order)) {
                found.add(order);
            }
            return;
        }
        for (int i = start; i < items.size() && found.size() < SUGGESTION_LIMIT; i++) {
            Collections.swap(items, start, i);
            permute(items, start + 1, found, used);
            Collections.swap(items, start, i);
        }
    }

    private List<String> orderOf(List<RankedParcel> parcels) {
        List<RankedParcel> sorted = new ArrayList<>(parcels);
        sorted.sort((left, right) -> Integer.compare(left.getRank(), right.getRank()));
        List<String> order = new ArrayList<>();
        for (RankedParcel parcel : sorted) {
            order.add(parcel.getTrackingNo());
        }
        return order;
    }

    private List<String> trackingNos(DelayPlan plan) {
        if (plan.getRankedParcelsJson() == null || plan.getRankedParcelsJson().isBlank()) {
            return List.of();
        }
        List<RankedParcel> ranked;
        try {
            ranked = objectMapper.readValue(plan.getRankedParcelsJson(), new TypeReference<List<RankedParcel>>() {
            });
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored plan is unreadable");
        }
        return orderOf(ranked);
    }

    private List<List<RankedParcel>> readSuggestions(DelayPlan plan) {
        if (plan.getSuggestionsJson() == null || plan.getSuggestionsJson().isBlank()
                || "[]".equals(plan.getSuggestionsJson().trim())) {
            return List.of();
        }
        try {
            return objectMapper.readValue(
                    plan.getSuggestionsJson(), new TypeReference<List<List<RankedParcel>>>() {
                    });
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored plan is unreadable");
        }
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
        response.setSource(plan.getSource() == null ? "SUGGESTED" : plan.getSource());
        response.setProposedRouteId(plan.getProposedRouteId());
        response.setSelectedSuggestion(plan.getSelectedSuggestion());
        response.setCreatedAt(plan.getCreatedAt());
        response.setDecidedAt(plan.getDecidedAt());
        response.setDecidedByUserId(plan.getDecidedByUserId());
        try {
            if (plan.getRankedParcelsJson() == null || plan.getRankedParcelsJson().isBlank()) {
                response.setRankedParcels(List.of());
            } else {
                response.setRankedParcels(objectMapper.readValue(
                        plan.getRankedParcelsJson(), new TypeReference<List<RankedParcel>>() {
                        }));
            }
            response.setSuggestions(readSuggestions(plan));
            if (plan.getDraftMessagesJson() == null) {
                response.setDraftMessages(List.of());
            } else {
                response.setDraftMessages(objectMapper.readValue(
                        plan.getDraftMessagesJson(), new TypeReference<List<DraftMessage>>() {
                        }));
            }
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored plan is unreadable");
        }
        return response;
    }
}
