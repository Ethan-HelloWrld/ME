package com.deego.fleet_service.dto;

import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public class LocationRequest {

    @NotNull
    private BigDecimal lng;
    @NotNull
    private BigDecimal lat;

    public BigDecimal getLng() {
        return lng;
    }

    public void setLng(BigDecimal lng) {
        this.lng = lng;
    }

    public BigDecimal getLat() {
        return lat;
    }

    public void setLat(BigDecimal lat) {
        this.lat = lat;
    }
}