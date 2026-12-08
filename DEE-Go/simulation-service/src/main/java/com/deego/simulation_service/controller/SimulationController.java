package com.deego.simulation_service.controller;

import com.deego.simulation_service.dto.SimulationResponse;
import com.deego.simulation_service.dto.StartSimulationRequest;
import com.deego.simulation_service.service.SimulationService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/simulations")
public class SimulationController {

    private final SimulationService simulationService;

    public SimulationController(SimulationService simulationService) {
        this.simulationService = simulationService;
    }

    @PostMapping
    public SimulationResponse start(@RequestBody(required = false) StartSimulationRequest request) {
        return simulationService.start(request);
    }

    @PostMapping("/live")
    public SimulationResponse play() {
        return simulationService.play();
    }

    @GetMapping("/{id}")
    public SimulationResponse run(@PathVariable Long id) {
        return simulationService.run(id);
    }
}