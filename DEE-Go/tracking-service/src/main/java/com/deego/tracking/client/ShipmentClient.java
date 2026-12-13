package com.deego.tracking.client;

import java.util.Map;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;

@FeignClient(name = "shipment-service")
public interface ShipmentClient {

    @GetMapping("/shipments/{trackingNo}")
    Map<String, Object> get(@PathVariable("trackingNo") String trackingNo);

    @GetMapping("/shipments/{trackingNo}")
    Map<String, Object> scopedGet(@PathVariable("trackingNo") String trackingNo,
            @RequestHeader("X-Deego-Organization-Id") Long organizationId,
            @RequestHeader("X-Deego-Branch-Id") Long branchId,
            @RequestHeader("X-Deego-Team-Role") String teamRole);

    @PatchMapping("/shipments/{trackingNo}/status")
    void updateStatus(@PathVariable("trackingNo") String trackingNo,
                      @RequestBody Map<String, String> body);
}
