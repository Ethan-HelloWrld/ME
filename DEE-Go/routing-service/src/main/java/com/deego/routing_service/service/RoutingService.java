package com.deego.routing_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.routing_service.client.NotificationClient;
import com.deego.routing_service.domain.DeliveryRoute;
import com.deego.routing_service.domain.ProposedRoute;
import com.deego.routing_service.domain.RouteStop;
import com.deego.routing_service.dto.ActualStopRequest;
import com.deego.routing_service.dto.CreateProposalRequest;
import com.deego.routing_service.dto.CreateRouteRequest;
import com.deego.routing_service.dto.MapResponse;
import com.deego.routing_service.dto.MostPendingResponse;
import com.deego.routing_service.dto.MapStopResponse;
import com.deego.routing_service.dto.NotifyRequest;
import com.deego.routing_service.dto.ProposalResponse;
import com.deego.routing_service.dto.RouteLoadResponse;
import com.deego.routing_service.dto.RouteResponse;
import com.deego.routing_service.dto.StopSummaryResponse;
import com.deego.routing_service.mapper.DeliveryRouteMapper;
import com.deego.routing_service.mapper.ProposedRouteMapper;
import com.deego.routing_service.mapper.RouteStopMapper;
import com.deego.routing_service.security.BranchScope;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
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
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RoutingService {

    private static final Logger log = LoggerFactory.getLogger(RoutingService.class);
    private static final Set<String> CLOSED = Set.of("DELIVERED", "FAILED", "CANCELLED");
    private static final BigDecimal WAREHOUSE_LNG = new BigDecimal("121.4737000");
    private static final BigDecimal WAREHOUSE_LAT = new BigDecimal("31.2304000");
    private static final BigDecimal LNG_STEP = new BigDecimal("0.0100000");
    private static final BigDecimal LAT_STEP = new BigDecimal("0.0080000");

    private final DeliveryRouteMapper routeMapper;
    private final RouteStopMapper stopMapper;
    private final ProposedRouteMapper proposedRouteMapper;
    private final NotificationClient notificationClient;
    private final ObjectMapper objectMapper;
    private final RestClient http;
    private final String shipmentUrl;
    private final String trackingUrl;

    public RoutingService(DeliveryRouteMapper routeMapper,
            RouteStopMapper stopMapper,
            ProposedRouteMapper proposedRouteMapper,
            NotificationClient notificationClient,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder,
            @Value("${shipment.service-url:http://localhost:8082}") String shipmentUrl,
            @Value("${tracking.service-url:http://localhost:8083}") String trackingUrl) {
        this.routeMapper = routeMapper;
        this.stopMapper = stopMapper;
        this.proposedRouteMapper = proposedRouteMapper;
        this.notificationClient = notificationClient;
        this.objectMapper = objectMapper;
        this.http = restClientBuilder.build();
        this.shipmentUrl = shipmentUrl;
        this.trackingUrl = trackingUrl;
    }

    @Transactional
    public RouteResponse create(CreateRouteRequest request, Long callerOrg, Long callerBranch, String teamRole) {
        List<String> trackingNos = cleanTrackingNos(request.getTrackingNos());
        Long branchId = BranchScope.writeBranch(teamRole, callerBranch, request.getBranchId());
        Long organizationId = callerOrg != null ? callerOrg : request.getOrganizationId();
        DeliveryRoute route = insertRoute(request.getCourierId(), request.getServiceDate(), trackingNos,
                organizationId, branchId);
        return toRoute(route, trackingNos.size());
    }

    @Transactional
    public void markActual(ActualStopRequest request) {
        LocalDateTime arrivedAt = request.getArrivedAt() != null ? request.getArrivedAt() : LocalDateTime.now();
        List<RouteStop> stops = stopMapper.selectList(
                new LambdaQueryWrapper<RouteStop>()
                        .eq(RouteStop::getTrackingNo, request.getTrackingNo().trim())
                        .orderByDesc(RouteStop::getId));
        for (RouteStop stop : stops) {
            if (stop.getActualArrival() == null) {
                stop.setActualArrival(arrivedAt);
                stop.setStopStatus("DONE");
                stopMapper.updateById(stop);
                return;
            }
        }
    }

    public RouteLoadResponse load(Long courierId, LocalDate serviceDate) {
        if (courierId == null || serviceDate == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Courier and date are required");
        }
        RouteLoadResponse response = new RouteLoadResponse();
        response.setCourierId(courierId);
        response.setServiceDate(serviceDate);
        BigDecimal weight = BigDecimal.ZERO;
        List<DeliveryRoute> routes = routeMapper.selectList(
                new LambdaQueryWrapper<DeliveryRoute>()
                        .eq(DeliveryRoute::getCourierId, courierId)
                        .eq(DeliveryRoute::getServiceDate, serviceDate));
        for (DeliveryRoute route : routes) {
            List<RouteStop> stops = stopMapper.selectList(
                    new LambdaQueryWrapper<RouteStop>().eq(RouteStop::getRouteId, route.getId()));
            for (RouteStop stop : stops) {
                response.setStopCount(response.getStopCount() + 1);
                String status = stop.getStopStatus() == null ? "PENDING" : stop.getStopStatus();
                if ("DONE".equals(status)) {
                    response.setDoneStops(response.getDoneStops() + 1);
                } else if ("SKIPPED".equals(status)) {
                    response.setSkippedStops(response.getSkippedStops() + 1);
                } else {
                    response.setPendingStops(response.getPendingStops() + 1);
                }
                weight = weight.add(weightOf(stop.getTrackingNo()));
            }
        }
        response.setWeightKg(weight);
        return response;
    }

    public MostPendingResponse mostPending(LocalDate day) {
        if (day == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Day is required");
        }
        Map<Long, Integer> pendingByCourier = new HashMap<>();
        List<DeliveryRoute> routes = routeMapper.selectList(
                new LambdaQueryWrapper<DeliveryRoute>().eq(DeliveryRoute::getServiceDate, day));
        for (DeliveryRoute route : routes) {
            if (route.getCourierId() == null) {
                continue;
            }
            int pending = 0;
            List<RouteStop> stops = stopMapper.selectList(
                    new LambdaQueryWrapper<RouteStop>().eq(RouteStop::getRouteId, route.getId()));
            for (RouteStop stop : stops) {
                String status = stop.getStopStatus() == null ? "PENDING" : stop.getStopStatus();
                if (!"DONE".equals(status) && !"SKIPPED".equals(status)) {
                    pending++;
                }
            }
            pendingByCourier.merge(route.getCourierId(), pending, Integer::sum);
        }
        Long winner = null;
        int most = 0;
        for (Map.Entry<Long, Integer> entry : pendingByCourier.entrySet()) {
            int count = entry.getValue();
            if (count <= 0) {
                continue;
            }
            if (winner == null || count > most || (count == most && entry.getKey() < winner)) {
                winner = entry.getKey();
                most = count;
            }
        }
        MostPendingResponse response = new MostPendingResponse();
        response.setDay(day);
        response.setCourierId(winner);
        response.setPendingStops(winner == null ? 0 : most);
        return response;
    }

    public StopSummaryResponse stopSummary(LocalDate day) {
        if (day == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Day is required");
        }
        StopSummaryResponse response = new StopSummaryResponse();
        response.setDay(day);
        int done = 0;
        for (RouteStop stop : stopMapper.selectList(new LambdaQueryWrapper<>())) {
            if ("DONE".equals(stop.getStopStatus()) && stop.getActualArrival() != null
                    && stop.getActualArrival().toLocalDate().equals(day)) {
                done++;
            }
        }
        response.setStopsCompleted(done);
        return response;
    }

    private BigDecimal weightOf(String trackingNo) {
        try {
            Map<String, Object> body = http.get()
                    .uri(shipmentUrl + "/shipments/" + trackingNo)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {
                    });
            if (body != null && body.get("weightKg") instanceof Number number) {
                return BigDecimal.valueOf(number.doubleValue());
            }
        } catch (RuntimeException ex) {
            log.warn("Could not read weight for {}: {}", trackingNo, ex.toString());
        }
        return BigDecimal.ZERO;
    }

    public List<RouteResponse> list(Long requestedBranch, String teamRole, Long callerBranch, Long callerOrg) {
        Long branchId = BranchScope.readBranch(teamRole, callerBranch, requestedBranch);
        LambdaQueryWrapper<DeliveryRoute> query = new LambdaQueryWrapper<DeliveryRoute>()
                .eq(DeliveryRoute::getBranchId, branchId)
                .orderByAsc(DeliveryRoute::getId);
        if (callerOrg != null && teamRole != null && !teamRole.isBlank()) {
            query.eq(DeliveryRoute::getOrganizationId, callerOrg);
        }
        List<RouteResponse> responses = new ArrayList<>();
        for (DeliveryRoute route : routeMapper.selectList(query)) {
            Long stops = stopMapper.selectCount(
                    new LambdaQueryWrapper<RouteStop>().eq(RouteStop::getRouteId, route.getId()));
            responses.add(toRoute(route, stops == null ? 0 : stops.intValue()));
        }
        return responses;
    }

    public MapResponse map(Long routeId, String teamRole, Long callerBranch, Long callerOrg) {
        DeliveryRoute route = routeMapper.selectById(routeId);
        if (route == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown route");
        }
        assertSameOrganization(callerOrg, route.getOrganizationId());
        BranchScope.checkRead(teamRole, callerBranch, route.getBranchId());
        List<RouteStop> stops = stopMapper.selectList(
                new LambdaQueryWrapper<RouteStop>()
                        .eq(RouteStop::getRouteId, routeId)
                        .orderByAsc(RouteStop::getSequenceNo));
        List<MapStopResponse> points = new ArrayList<>();
        for (RouteStop stop : stops) {
            MapStopResponse point = new MapStopResponse();
            point.setSequenceNo(stop.getSequenceNo());
            point.setTrackingNo(stop.getTrackingNo());
            point.setPlannedEta(stop.getPlannedEta());
            point.setStopStatus(stop.getStopStatus());
            point.setLng(lng(stop.getSequenceNo()));
            point.setLat(lat(stop.getSequenceNo()));
            points.add(point);
        }
        MapResponse response = new MapResponse();
        response.setRouteId(route.getId());
        response.setCourierId(route.getCourierId());
        response.setStatus(route.getStatus());
        response.setPolyline(route.getPolyline());
        response.setStops(points);
        return response;
    }

    @Transactional
    public ProposalResponse propose(CreateProposalRequest request, Long callerOrg, Long callerBranch, String teamRole) {
        List<String> trackingNos = cleanTrackingNos(request.getTrackingNos());
        ProposedRoute existing = proposalForPlan(request.getDelayPlanId());
        if (existing != null) {
            return toProposal(existing);
        }
        Long branchId = BranchScope.writeBranch(teamRole, callerBranch, request.getBranchId());
        Long organizationId = callerOrg != null ? callerOrg : request.getOrganizationId();
        if (branchId == null) {
            long[] stamp = stampFromShipments(trackingNos);
            if (stamp != null) {
                if (organizationId == null && stamp[0] > 0) {
                    organizationId = stamp[0];
                }
                branchId = stamp[1];
            }
        }
        StoredProposal stored = new StoredProposal();
        stored.setServiceDate(request.getServiceDate().toString());
        stored.setTrackingNos(trackingNos);
        ProposedRoute proposal = new ProposedRoute();
        proposal.setDelayPlanId(request.getDelayPlanId());
        proposal.setCourierId(request.getCourierId());
        proposal.setOrganizationId(organizationId);
        proposal.setBranchId(branchId);
        proposal.setStatus("PENDING");
        proposal.setPolyline(polyline(trackingNos));
        proposal.setStopsJson(writeJson(stored));
        proposal.setCreatedAt(LocalDateTime.now());
        proposedRouteMapper.insert(proposal);
        return toProposal(proposal);
    }

    public ProposalResponse proposal(Long id, String teamRole, Long callerBranch, Long callerOrg) {
        ProposedRoute proposal = requireProposal(id);
        assertSameOrganization(callerOrg, proposal.getOrganizationId());
        BranchScope.checkRead(teamRole, callerBranch, proposal.getBranchId());
        return toProposal(proposal);
    }

    @Transactional
    public ProposalResponse apply(Long id, String teamRole, Long callerBranch, Long callerOrg) {
        ProposedRoute proposal = requireProposal(id);
        assertSameOrganization(callerOrg, proposal.getOrganizationId());
        BranchScope.checkWrite(teamRole, callerBranch, proposal.getBranchId());
        return apply(id);
    }

    @Transactional
    public ProposalResponse apply(Long id) {
        ProposedRoute proposal = requireProposal(id);
        StoredProposal stored = readStored(proposal);
        if ("APPROVED".equals(proposal.getStatus())) {
            return toProposal(proposal);
        }
        LocalDate serviceDate = LocalDate.parse(stored.getServiceDate());
        List<DeliveryRoute> planned = routeMapper.selectList(
                new LambdaQueryWrapper<DeliveryRoute>()
                        .eq(DeliveryRoute::getCourierId, proposal.getCourierId())
                        .eq(DeliveryRoute::getServiceDate, serviceDate)
                        .eq(DeliveryRoute::getStatus, "PLANNED"));
        for (DeliveryRoute route : planned) {
            route.setStatus("SUPERSEDED");
            routeMapper.updateById(route);
            List<RouteStop> stops = stopMapper.selectList(
                    new LambdaQueryWrapper<RouteStop>().eq(RouteStop::getRouteId, route.getId()));
            for (RouteStop stop : stops) {
                if ("PENDING".equals(stop.getStopStatus())) {
                    stop.setStopStatus("REASSIGNED");
                    stopMapper.updateById(stop);
                }
            }
        }
        DeliveryRoute route = insertRoute(proposal.getCourierId(), serviceDate, stored.getTrackingNos(),
                proposal.getOrganizationId(), proposal.getBranchId());
        stored.setAppliedRouteId(route.getId());
        proposal.setStatus("APPROVED");
        proposal.setStopsJson(writeJson(stored));
        proposedRouteMapper.updateById(proposal);
        List<String> trackingNos = List.copyOf(stored.getTrackingNos());
        Long delayPlanId = proposal.getDelayPlanId();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                notifyStops(delayPlanId, trackingNos);
                markDelayed(trackingNos);
            }
        });
        return toProposal(proposal);
    }

    private DeliveryRoute insertRoute(Long courierId, LocalDate serviceDate, List<String> trackingNos,
            Long organizationId, Long branchId) {
        LocalDateTime firstEta = LocalDateTime.of(serviceDate, LocalTime.of(9, 0));
        DeliveryRoute route = new DeliveryRoute();
        route.setCourierId(courierId);
        route.setOrganizationId(organizationId);
        route.setBranchId(branchId);
        route.setServiceDate(serviceDate);
        route.setStatus("PLANNED");
        route.setPolyline(polyline(trackingNos));
        route.setCreatedAt(LocalDateTime.now());
        routeMapper.insert(route);
        for (int i = 0; i < trackingNos.size(); i++) {
            RouteStop stop = new RouteStop();
            stop.setRouteId(route.getId());
            stop.setSequenceNo(i + 1);
            stop.setTrackingNo(trackingNos.get(i));
            stop.setPlannedEta(firstEta.plusMinutes(30L * i));
            stop.setStopStatus("PENDING");
            stopMapper.insert(stop);
        }
        return route;
    }

    private void markDelayed(List<String> trackingNos) {
        for (String trackingNo : trackingNos) {
            String status = shipmentStatus(trackingNo);
            if (status == null || CLOSED.contains(status) || "DELAYED".equals(status)) {
                continue;
            }
            try {
                http.post()
                        .uri(trackingUrl + "/tracking/events")
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of(
                                "trackingNo", trackingNo,
                                "eventType", "DELAYED",
                                "actorType", "SYSTEM"))
                        .retrieve()
                        .toBodilessEntity();
            } catch (RuntimeException ex) {
                log.warn("Could not mark {} delayed: {}", trackingNo, ex.toString());
            }
        }
    }

    private long[] stampFromShipments(List<String> trackingNos) {
        for (String trackingNo : trackingNos) {
            try {
                Map<String, Object> body = http.get()
                        .uri(shipmentUrl + "/shipments/" + trackingNo)
                        .retrieve()
                        .body(new ParameterizedTypeReference<Map<String, Object>>() {
                        });
                if (body == null || !(body.get("branchId") instanceof Number branch)) {
                    continue;
                }
                long organizationId = body.get("organizationId") instanceof Number org ? org.longValue() : -1L;
                return new long[] {organizationId, branch.longValue()};
            } catch (RuntimeException ex) {
                log.warn("Could not read branch for {}: {}", trackingNo, ex.toString());
            }
        }
        return null;
    }

    private void assertSameOrganization(Long callerOrg, Long recordOrg) {
        if (callerOrg != null && recordOrg != null && !callerOrg.equals(recordOrg)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
    }

    private RouteResponse toRoute(DeliveryRoute route, int stopCount) {
        RouteResponse response = new RouteResponse();
        response.setId(route.getId());
        response.setCourierId(route.getCourierId());
        response.setOrganizationId(route.getOrganizationId());
        response.setBranchId(route.getBranchId());
        response.setServiceDate(route.getServiceDate());
        response.setStatus(route.getStatus());
        response.setStopCount(stopCount);
        return response;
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

    private void notifyStops(Long delayPlanId, List<String> trackingNos) {
        for (String trackingNo : trackingNos) {
            try {
                NotifyRequest request = new NotifyRequest();
                request.setChannel("WS");
                request.setTarget(trackingNo);
                request.setTemplateKey("DELAY_APPROVED");
                request.setPayloadJson(objectMapper.writeValueAsString(
                        Map.of("trackingNo", trackingNo, "delayPlanId", delayPlanId)));
                notificationClient.send(request);
            } catch (Exception ex) {
                log.warn("Delay message for {} was not stored: {}", trackingNo, ex.toString());
            }
        }
    }

    private ProposedRoute proposalForPlan(Long delayPlanId) {
        List<ProposedRoute> rows = proposedRouteMapper.selectList(
                new LambdaQueryWrapper<ProposedRoute>()
                        .eq(ProposedRoute::getDelayPlanId, delayPlanId)
                        .orderByDesc(ProposedRoute::getId)
                        .last("LIMIT 1"));
        return rows.isEmpty() ? null : rows.get(0);
    }

    private ProposedRoute requireProposal(Long id) {
        ProposedRoute proposal = proposedRouteMapper.selectById(id);
        if (proposal == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown proposal");
        }
        return proposal;
    }

    private ProposalResponse toProposal(ProposedRoute proposal) {
        StoredProposal stored = readStored(proposal);
        ProposalResponse response = new ProposalResponse();
        response.setId(proposal.getId());
        response.setDelayPlanId(proposal.getDelayPlanId());
        response.setCourierId(proposal.getCourierId());
        response.setOrganizationId(proposal.getOrganizationId());
        response.setBranchId(proposal.getBranchId());
        response.setServiceDate(LocalDate.parse(stored.getServiceDate()));
        response.setStatus(proposal.getStatus());
        response.setPolyline(proposal.getPolyline());
        response.setTrackingNos(stored.getTrackingNos());
        response.setRouteId(stored.getAppliedRouteId());
        return response;
    }

    private StoredProposal readStored(ProposedRoute proposal) {
        try {
            return objectMapper.readValue(proposal.getStopsJson(), StoredProposal.class);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored proposal is unreadable");
        }
    }

    private String writeJson(StoredProposal stored) {
        try {
            return objectMapper.writeValueAsString(stored);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Proposal could not be stored");
        }
    }

    private List<String> cleanTrackingNos(List<String> raw) {
        if (raw == null || raw.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A route needs at least one parcel");
        }
        List<String> trackingNos = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String value : raw) {
            if (value == null || value.isBlank()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "trackingNos contains a blank value");
            }
            String trackingNo = value.trim();
            if (!seen.add(trackingNo)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Duplicate stop " + trackingNo);
            }
            trackingNos.add(trackingNo);
        }
        return trackingNos;
    }

    private String polyline(List<String> trackingNos) {
        StringBuilder line = new StringBuilder();
        line.append(WAREHOUSE_LNG.toPlainString()).append(',').append(WAREHOUSE_LAT.toPlainString());
        for (int i = 0; i < trackingNos.size(); i++) {
            int sequence = i + 1;
            line.append(';').append(lng(sequence).toPlainString()).append(',').append(lat(sequence).toPlainString());
        }
        return line.toString();
    }

    private BigDecimal lng(int sequence) {
        return WAREHOUSE_LNG.add(LNG_STEP.multiply(BigDecimal.valueOf(sequence)));
    }

    private BigDecimal lat(int sequence) {
        return WAREHOUSE_LAT.add(LAT_STEP.multiply(BigDecimal.valueOf(sequence)));
    }

    public static class StoredProposal {

        private String serviceDate;
        private List<String> trackingNos;
        private Long appliedRouteId;

        public String getServiceDate() {
            return serviceDate;
        }

        public void setServiceDate(String serviceDate) {
            this.serviceDate = serviceDate;
        }

        public List<String> getTrackingNos() {
            return trackingNos;
        }

        public void setTrackingNos(List<String> trackingNos) {
            this.trackingNos = trackingNos;
        }

        public Long getAppliedRouteId() {
            return appliedRouteId;
        }

        public void setAppliedRouteId(Long appliedRouteId) {
            this.appliedRouteId = appliedRouteId;
        }
    }
}
