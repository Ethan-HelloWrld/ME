package com.deego.routing_service.dto;

import jakarta.validation.constraints.NotBlank;
import java.time.LocalDateTime;

public class ActualStopRequest {

    @NotBlank
    private String trackingNo;
    private LocalDateTime arrivedAt;

    public String getTrackingNo() {
        return trackingNo;
    }

    public void setTrackingNo(String trackingNo) {
        this.trackingNo = trackingNo;
    }

    public LocalDateTime getArrivedAt() {
        return arrivedAt;
    }

    public void setArrivedAt(LocalDateTime arrivedAt) {
        this.arrivedAt = arrivedAt;
    }
}
