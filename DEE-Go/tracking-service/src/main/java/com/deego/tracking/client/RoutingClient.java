package com.deego.tracking.client;

import java.util.Map;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@FeignClient(name = "routing-service")
public interface RoutingClient {

    @PostMapping("/routes/stops/actual")
    void markActual(@RequestBody Map<String, String> body);
}
