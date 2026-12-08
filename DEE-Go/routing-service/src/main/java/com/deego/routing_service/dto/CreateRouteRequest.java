package com.deego.routing_service.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;

public class CreateRouteRequest {

    @NotNull
    private Long courierId;
    @NotNull
    private LocalDate serviceDate;
    @NotEmpty
    private List<String> trackingNos;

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

    public List<String> getTrackingNos() {
        return trackingNos;
    }

    public void setTrackingNos(List<String> trackingNos) {
        this.trackingNos = trackingNos;
    }
}