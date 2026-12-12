package com.deego.shipment.dto;

import jakarta.validation.constraints.NotBlank;
import java.time.LocalDateTime;

public class UpdateStatusRequest {
    @NotBlank
    private String status;
    private LocalDateTime occurredAt;

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public LocalDateTime getOccurredAt() {
        return occurredAt;
    }

    public void setOccurredAt(LocalDateTime occurredAt) {
        this.occurredAt = occurredAt;
    }
}