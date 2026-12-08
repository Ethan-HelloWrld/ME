package com.deego.fleet_service.dto;

import jakarta.validation.constraints.NotNull;

public class StartShiftRequest {

    @NotNull
    private Long courierId;
    @NotNull
    private Long vehicleId;

    public Long getCourierId() {
        return courierId;
    }

    public void setCourierId(Long courierId) {
        this.courierId = courierId;
    }

    public Long getVehicleId() {
        return vehicleId;
    }

    public void setVehicleId(Long vehicleId) {
        this.vehicleId = vehicleId;
    }
}