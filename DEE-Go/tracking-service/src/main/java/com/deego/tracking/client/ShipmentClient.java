package com.deego.tracking.client;

import java.util.Map;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;

@FeignClient(name = "shipment-service")
public interface ShipmentClient {

    @GetMapping("/shipments/{trackingNo}")
    Map<String, Object> get(@PathVariable("trackingNo") String trackingNo);

    @PatchMapping("/shipments/{trackingNo}/status")
    void updateStatus(@PathVariable("trackingNo") String trackingNo,
                      @RequestBody Map<String, String> body);
}
