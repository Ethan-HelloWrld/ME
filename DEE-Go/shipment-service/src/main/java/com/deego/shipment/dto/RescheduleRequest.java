package com.deego.shipment.dto;

import java.time.LocalDateTime;

public class RescheduleRequest {

    private LocalDateTime promisedStart;
    private LocalDateTime promisedEnd;

    public LocalDateTime getPromisedStart() {
        return promisedStart;
    }

    public void setPromisedStart(LocalDateTime promisedStart) {
        this.promisedStart = promisedStart;
    }

    public LocalDateTime getPromisedEnd() {
        return promisedEnd;
    }

    public void setPromisedEnd(LocalDateTime promisedEnd) {
        this.promisedEnd = promisedEnd;
    }
}
