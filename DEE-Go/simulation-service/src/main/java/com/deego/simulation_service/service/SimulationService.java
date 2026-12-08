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
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class SimulationService {

    static final String DEMO = "demo-1";

    private final SimulationRunMapper runMapper;
    private final SimulationStepLogMapper stepMapper;
    private final ObjectMapper objectMapper;

    public SimulationService(SimulationRunMapper runMapper,
            SimulationStepLogMapper stepMapper,
            ObjectMapper objectMapper) {
        this.runMapper = runMapper;
        this.stepMapper = stepMapper;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public SimulationResponse start(StartSimulationRequest request) {
        String script = request == null || request.getScriptVersion() == null || request.getScriptVersion().isBlank()
                ? DEMO
                : request.getScriptVersion().trim();
        if (!DEMO.equals(script)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown script");
        }
        LocalDateTime startedAt = LocalDateTime.now();
        SimulationRun run = new SimulationRun();
        run.setScriptVersion(script);
        run.setStatus("RUNNING");
        run.setStartedAt(startedAt);
        runMapper.insert(run);

        List<Map<String, Object>> beats = List.of(
                Map.of("beat", "BOOKED", "detail", Map.of("trackingNo", "DG-SIM-1001")),
                Map.of("beat", "ARRIVED", "detail", Map.of("trackingNo", "DG-SIM-1001", "warehouse", "WH-1")),
                Map.of("beat", "SORTED", "detail", Map.of("trackingNo", "DG-SIM-1001", "routeCode", "R-EAST")),
                Map.of("beat", "ROUTED", "detail", Map.of("courierId", 7, "stops", 1)),
                Map.of("beat", "BREAKDOWN", "detail", Map.of("reason", "BREAKDOWN", "plate", "DEE-100")),
                Map.of("beat", "PLAN_READY", "detail", Map.of("status", "PENDING")));
        for (Map<String, Object> beat : beats) {
            SimulationStepLog step = new SimulationStepLog();
            step.setRunId(run.getId());
            step.setBeat((String) beat.get("beat"));
            step.setAtTime(LocalDateTime.now());
            step.setDetailJson(writeJson(beat.get("detail")));
            stepMapper.insert(step);
        }
        run.setStatus("COMPLETED");
        run.setFinishedAt(LocalDateTime.now());
        runMapper.updateById(run);
        return toResponse(run);
    }

    public SimulationResponse run(Long id) {
        SimulationRun run = runMapper.selectById(id);
        if (run == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown run");
        }
        return toResponse(run);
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