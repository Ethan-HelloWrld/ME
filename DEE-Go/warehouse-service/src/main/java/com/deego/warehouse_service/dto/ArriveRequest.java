package com.deego.warehouse_service.dto;

import jakarta.validation.constraints.NotBlank;

public class ArriveRequest {

    @NotBlank
    private String trackingNo;
    private Long warehouseId;

    public String getTrackingNo() {
        return trackingNo;
    }

    public void setTrackingNo(String trackingNo) {
        this.trackingNo = trackingNo;
    }

    public Long getWarehouseId() {
        return warehouseId;
    }

    public void setWarehouseId(Long warehouseId) {
        this.warehouseId = warehouseId;
    }
}