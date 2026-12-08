package com.deego.ai_agent_service.dto;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public class ApplyPlanRequest {

    @NotNull
    private Long courierId;
    @NotNull
    private LocalDate serviceDate;

    public Long getCourierId() {
        return courierId;
    }

    public void setCourierId(Long courierId) {
        this.courierId = courierId;
    }

    public LocalDate getServiceDate() {
        return serviceDate;
    }

    public void setServiceDate(LocalDate serviceDate) {
        this.serviceDate = serviceDate;
    }
}