package com.deego.warehouse_service.dto;

import jakarta.validation.constraints.NotBlank;
import java.math.BigDecimal;

public class OpenWarehouseRequest {

    @NotBlank
    private String code;
    @NotBlank
    private String name;
    @NotBlank
    private String address;
    private BigDecimal lat;
    private BigDecimal lng;

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public BigDecimal getLat() {
        return lat;
    }

    public void setLat(BigDecimal lat) {
        this.lat = lat;
    }

    public BigDecimal getLng() {
        return lng;
    }

    public void setLng(BigDecimal lng) {
        this.lng = lng;
    }
}
