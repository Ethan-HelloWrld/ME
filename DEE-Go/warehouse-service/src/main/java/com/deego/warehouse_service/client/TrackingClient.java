package com.deego.warehouse_service.client;

import java.util.Map;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@FeignClient(name = "tracking-service")
public interface TrackingClient {

    @PostMapping("/tracking/events")
    String record(@RequestBody Map<String, Object> body);
}