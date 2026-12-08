package com.deego.routing_service.controller;

import com.deego.routing_service.dto.CreateRouteRequest;
import com.deego.routing_service.dto.MapResponse;
import com.deego.routing_service.dto.RouteResponse;
import com.deego.routing_service.service.RoutingService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/routes")
public class RoutingController {

    private final RoutingService routingService;

    public RoutingController(RoutingService routingService) {
        this.routingService = routingService;
    }

    @PostMapping
    public RouteResponse create(@Valid @RequestBody CreateRouteRequest request) {
        return routingService.create(request);
    }

    @GetMapping("/{id}/map")
    public MapResponse map(@PathVariable Long id) {
        return routingService.map(id);
    }
}