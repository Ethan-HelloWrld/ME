package com.deego.shipment.service;

import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** The scan spine plus explicit recovery states; closed rows are handled by the service. */
final class ShipmentTransitions {
    private static final Map<String, Set<String>> NEXT = Map.of(
            "CREATED", Set.of("AT_WAREHOUSE", "RESCHEDULED", "DELAYED", "CANCELLED"),
            "AT_WAREHOUSE", Set.of("SORTED", "OUT_FOR_DELIVERY", "RESCHEDULED", "DELAYED", "CANCELLED"),
            "SORTED", Set.of("OUT_FOR_DELIVERY", "RESCHEDULED", "DELAYED", "CANCELLED"),
            "OUT_FOR_DELIVERY", Set.of("DELIVERED", "FAILED", "DELAYED", "RESCHEDULED", "CANCELLED"),
            "DELAYED", Set.of("OUT_FOR_DELIVERY", "RESCHEDULED", "CANCELLED"),
            "RESCHEDULED", Set.of("AT_WAREHOUSE", "SORTED", "OUT_FOR_DELIVERY", "DELAYED", "CANCELLED"));

    private ShipmentTransitions() { }

    static void check(String current, String next) {
        if (!next.equals(current) && !NEXT.getOrDefault(current, Set.of()).contains(next)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid shipment transition");
        }
    }
}
