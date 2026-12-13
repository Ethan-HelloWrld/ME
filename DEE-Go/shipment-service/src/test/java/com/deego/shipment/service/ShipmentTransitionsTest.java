package com.deego.shipment.service;

import static org.junit.jupiter.api.Assertions.*;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

class ShipmentTransitionsTest {
    @Test void followsScanSpineAndRecovery() {
        String[] spine = {"CREATED", "AT_WAREHOUSE", "SORTED", "OUT_FOR_DELIVERY", "DELIVERED"};
        for (int i = 1; i < spine.length; i++) ShipmentTransitions.check(spine[i - 1], spine[i]);
        ShipmentTransitions.check("AT_WAREHOUSE", "OUT_FOR_DELIVERY"); // Existing scan contract.
        ShipmentTransitions.check("OUT_FOR_DELIVERY", "DELAYED");
        ShipmentTransitions.check("DELAYED", "OUT_FOR_DELIVERY");
        ShipmentTransitions.check("OUT_FOR_DELIVERY", "FAILED");
        ShipmentTransitions.check("CREATED", "CREATED");
    }

    @Test void rejectsSkippingDeliveryAndMovingBackwards() {
        for (String[] pair : new String[][] {{"CREATED", "DELIVERED"}, {"CREATED", "OUT_FOR_DELIVERY"},
                {"SORTED", "CREATED"}, {"OUT_FOR_DELIVERY", "AT_WAREHOUSE"}, {"UNKNOWN", "SORTED"}}) {
            ResponseStatusException error = assertThrows(ResponseStatusException.class,
                    () -> ShipmentTransitions.check(pair[0], pair[1]));
            assertEquals(HttpStatus.BAD_REQUEST, error.getStatusCode());
        }
    }
}
