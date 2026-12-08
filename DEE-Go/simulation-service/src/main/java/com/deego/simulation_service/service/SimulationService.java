package com.deego.simulation_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.simulation_service.domain.SimulationRun;
import com.deego.simulation_service.domain.SimulationStepLog;
import com.deego.simulation_service.dto.SimulationResponse;
import com.deego.simulation_service.dto.StartSimulationRequest;
import com.deego.simulation_service.dto.StepResponse;
import com.deego.simulation_service.mapper.SimulationRunMapper;
import com.deego.simulation_service.mapper.SimulationStepLogMapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SimulationService {

    static final String DEMO = "demo-1";
    static final String LIVE = "live-1";

    private final SimulationRunMapper runMapper;
    private final SimulationStepLogMapper stepMapper;
    private final ObjectMapper objectMapper;
    private final RestClient http;
    private final String userUrl;
    private final String shipmentUrl;
    private final String trackingUrl;
    private final String warehouseUrl;
    private final String fleetUrl;
    private final String routingUrl;
    private final String aiUrl;

    public SimulationService(SimulationRunMapper runMapper,
            SimulationStepLogMapper stepMapper,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder,
            @Value("${sim.user-url:http://localhost:8081}") String userUrl,
            @Value("${sim.shipment-url:http://localhost:8082}") String shipmentUrl,
            @Value("${sim.tracking-url:http://localhost:8083}") String trackingUrl,
            @Value("${sim.warehouse-url:http://localhost:8084}") String warehouseUrl,
            @Value("${sim.fleet-url:http://localhost:8085}") String fleetUrl,
            @Value("${sim.routing-url:http://localhost:8086}") String routingUrl,
            @Value("${sim.ai-url:http://localhost:8088}") String aiUrl) {
        this.runMapper = runMapper;
        this.stepMapper = stepMapper;
        this.objectMapper = objectMapper;
        this.http = restClientBuilder.build();
        this.userUrl = userUrl;
        this.shipmentUrl = shipmentUrl;
        this.trackingUrl = trackingUrl;
        this.warehouseUrl = warehouseUrl;
        this.fleetUrl = fleetUrl;
        this.routingUrl = routingUrl;
        this.aiUrl = aiUrl;
    }

    @Transactional
    public SimulationResponse start(StartSimulationRequest request) {
        String script = request == null || request.getScriptVersion() == null || request.getScriptVersion().isBlank()
                ? DEMO
                : request.getScriptVersion().trim();
        if (!DEMO.equals(script)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown script");
        }
        SimulationRun run = openRun(script);
        List<Map<String, Object>> beats = List.of(
                Map.of("beat", "BOOKED", "detail", Map.of("trackingNo", "DG-SIM-1001")),
                Map.of("beat", "ARRIVED", "detail", Map.of("trackingNo", "DG-SIM-1001", "warehouse", "WH-1")),
                Map.of("beat", "SORTED", "detail", Map.of("trackingNo", "DG-SIM-1001", "routeCode", "R-EAST")),
                Map.of("beat", "ROUTED", "detail", Map.of("courierId", 7, "stops", 1)),
                Map.of("beat", "BREAKDOWN", "detail", Map.of("reason", "BREAKDOWN", "plate", "DEE-100")),
                Map.of("beat", "PLAN_READY", "detail", Map.of("status", "PENDING")));
        for (Map<String, Object> beat : beats) {
            record(run, (String) beat.get("beat"), beat.get("detail"));
        }
        finish(run, "COMPLETED");
        return toResponse(run);
    }

    public SimulationResponse play() {
        SimulationRun run = openRun(LIVE);
        try {
            long stamp = System.currentTimeMillis();
            Map<String, Object> shipper = post(userUrl + "/auth/register", Map.of(
                    "email", "sim.shipper." + stamp + "@deego.test",
                    "password", "secret12",
                    "fullName", "Sim Shipper",
                    "role", "CUSTOMER",
                    "organizationName", "Sim Co " + stamp));
            Map<String, Object> shipment = post(shipmentUrl + "/shipments", Map.of(
                    "organizationId", asLong(shipper.get("organizationId")),
                    "senderName", "DEE-Go Simulation",
                    "senderAddress", "12 Warehouse Rd",
                    "recipientName", "Sim Recipient",
                    "recipientPhone", "555-0100",
                    "recipientAddress", "88 Demo St"));
            String trackingNo = String.valueOf(shipment.get("trackingNo"));
            post(trackingUrl + "/tracking/events", Map.of(
                    "trackingNo", trackingNo,
                    "eventType", "BOOKED",
                    "actorType", "SIM"));
            record(run, "BOOKED", Map.of("trackingNo", trackingNo));

            Map<String, Object> warehouse = post(warehouseUrl + "/warehouse", Map.of(
                    "code", "WH-SIM",
                    "name", "Simulation Dock",
                    "address", "12 Warehouse Rd"));
            long warehouseId = asLong(warehouse.get("id"));
            post(warehouseUrl + "/warehouse/arrivals", Map.of(
                    "trackingNo", trackingNo,
                    "warehouseId", warehouseId));
            record(run, "ARRIVED", Map.of("trackingNo", trackingNo, "warehouseId", warehouseId));

            post(warehouseUrl + "/warehouse/sorts", Map.of(
                    "trackingNo", trackingNo,
                    "routeCode", "R-EAST",
                    "waveCode", "AM",
                    "warehouseId", warehouseId));
            record(run, "SORTED", Map.of("trackingNo", trackingNo, "routeCode", "R-EAST"));

            Map<String, Object> courierUser = post(userUrl + "/auth/register", Map.of(
                    "email", "sim.courier." + stamp + "@deego.test",
                    "password", "secret12",
                    "fullName", "Sim Courier",
                    "role", "COURIER",
                    "organizationName", "Sim Fleet " + stamp));
            Map<String, Object> courier = post(fleetUrl + "/fleet/couriers", Map.of(
                    "userId", asLong(courierUser.get("userId")),
                    "employeeNo", "S-" + stamp,
                    "phone", "555-0190"));
            long courierId = asLong(courier.get("id"));
            Map<String, Object> vehicle = post(fleetUrl + "/fleet/vehicles", Map.of(
                    "plateNo", "DEE-L-" + stamp,
                    "capacity", 20));
            post(fleetUrl + "/fleet/shifts", Map.of(
                    "courierId", courierId,
                    "vehicleId", asLong(vehicle.get("id"))));
            Map<String, Object> route = post(routingUrl + "/routes", Map.of(
                    "courierId", courierId,
                    "serviceDate", LocalDate.now().toString(),
                    "trackingNos", List.of(trackingNo)));
            record(run, "ROUTED", Map.of("routeId", asLong(route.get("id")), "courierId", courierId));

            Map<String, Object> delay = post(fleetUrl + "/fleet/delays", Map.of(
                    "courierId", courierId,
                    "reason", "BREAKDOWN",
                    "detail", "simulation"));
            long incidentId = asLong(delay.get("id"));
            record(run, "BREAKDOWN", Map.of("incidentId", incidentId, "reason", "BREAKDOWN"));

            Map<String, Object> plan = post(aiUrl + "/plans", Map.of(
                    "incidentId", incidentId,
                    "reason", "BREAKDOWN",
                    "trackingNos", List.of(trackingNo)));
            record(run, "PLAN_READY", Map.of(
                    "planId", asLong(plan.get("id")),
                    "status", String.valueOf(plan.get("status"))));
            finish(run, "COMPLETED");
        } catch (Exception ex) {
            String message = ex.getMessage() == null ? ex.toString() : ex.getMessage();
            if (message.length() > 500) {
                message = message.substring(0, 500);
            }
            record(run, "FAILED", Map.of("error", message));
            finish(run, "FAILED");
        }
        return toResponse(runMapper.selectById(run.getId()));
    }

    public SimulationResponse run(Long id) {
        SimulationRun run = runMapper.selectById(id);
        if (run == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown run");
        }
        return toResponse(run);
    }

    private SimulationRun openRun(String script) {
        SimulationRun run = new SimulationRun();
        run.setScriptVersion(script);
        run.setStatus("RUNNING");
        run.setStartedAt(LocalDateTime.now());
        runMapper.insert(run);
        return run;
    }

    private void finish(SimulationRun run, String status) {
        run.setStatus(status);
        run.setFinishedAt(LocalDateTime.now());
        runMapper.updateById(run);
    }

    private void record(SimulationRun run, String beat, Object detail) {
        SimulationStepLog step = new SimulationStepLog();
        step.setRunId(run.getId());
        step.setBeat(beat);
        step.setAtTime(LocalDateTime.now());
        step.setDetailJson(writeJson(detail));
        stepMapper.insert(step);
    }

    private Map<String, Object> post(String url, Object body) {
        Map<String, Object> response = http.post()
                .uri(url)
                .contentType(MediaType.APPLICATION_JSON)
                .body(body)
                .retrieve()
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

    private SimulationResponse toResponse(SimulationRun run) {
        List<SimulationStepLog> rows = stepMapper.selectList(
                new LambdaQueryWrapper<SimulationStepLog>()
                        .eq(SimulationStepLog::getRunId, run.getId())
                        .orderByAsc(SimulationStepLog::getId));
        List<StepResponse> steps = new ArrayList<>();
        for (SimulationStepLog row : rows) {
            StepResponse step = new StepResponse();
            step.setBeat(row.getBeat());
            step.setAtTime(row.getAtTime());
            step.setDetail(readDetail(row.getDetailJson()));
            steps.add(step);
        }
        SimulationResponse response = new SimulationResponse();
        response.setId(run.getId());
        response.setScriptVersion(run.getScriptVersion());
        response.setStatus(run.getStatus());
        response.setStartedAt(run.getStartedAt());
        response.setFinishedAt(run.getFinishedAt());
        response.setSteps(steps);
        return response;
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Step could not be stored");
        }
    }

    private Map<String, Object> readDetail(String json) {
        try {
            return objectMapper.readValue(json, new TypeReference<Map<String, Object>>() {
            });
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Stored step is unreadable");
        }
    }
}