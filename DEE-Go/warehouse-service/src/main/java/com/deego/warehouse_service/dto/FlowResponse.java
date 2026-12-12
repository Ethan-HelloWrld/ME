package com.deego.warehouse_service.dto;

import java.time.LocalDate;

public class FlowResponse {

    private LocalDate day;
    private Long warehouseId;
    private int arrived;
    private int sorted;
    private int waiting;
    private int averageDwellMinutes;

    public LocalDate getDay() {
        return day;
    }

    public void setDay(LocalDate day) {
        this.day = day;
    }

    public Long getWarehouseId() {
        return warehouseId;
    }

    public void setWarehouseId(Long warehouseId) {
        this.warehouseId = warehouseId;
    }

    public int getArrived() {
        return arrived;
    }

    public void setArrived(int arrived) {
        this.arrived = arrived;
    }

    public int getSorted() {
        return sorted;
    }

    public void setSorted(int sorted) {
        this.sorted = sorted;
    }

    public int getWaiting() {
        return waiting;
    }

    public void setWaiting(int waiting) {
        this.waiting = waiting;
    }

    public int getAverageDwellMinutes() {
        return averageDwellMinutes;
    }

    public void setAverageDwellMinutes(int averageDwellMinutes) {
        this.averageDwellMinutes = averageDwellMinutes;
    }
}
