package com.deego.fleet_service.dto;

import jakarta.validation.constraints.NotBlank;

public class CreateVehicleRequest {

    @NotBlank
    private String plateNo;
    private Integer capacity;

    public String getPlateNo() {
        return plateNo;
    }

    public void setPlateNo(String plateNo) {
        this.plateNo = plateNo;
    }

    public Integer getCapacity() {
        return capacity;
    }

    public void setCapacity(Integer capacity) {
        this.capacity = capacity;
    }
}