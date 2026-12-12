package com.deego.routing_service.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public class RouteLoadResponse {

    private Long courierId;
    private LocalDate serviceDate;
    private int stopCount;
    private int pendingStops;
    private int doneStops;
    private int skippedStops;
    private BigDecimal weightKg;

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

    public int getStopCount() {
        return stopCount;
    }

    public void setStopCount(int stopCount) {
        this.stopCount = stopCount;
    }

    public int getPendingStops() {
        return pendingStops;
    }

    public void setPendingStops(int pendingStops) {
        this.pendingStops = pendingStops;
    }

    public int getDoneStops() {
        return doneStops;
    }

    public void setDoneStops(int doneStops) {
        this.doneStops = doneStops;
    }

    public int getSkippedStops() {
        return skippedStops;
    }

    public void setSkippedStops(int skippedStops) {
        this.skippedStops = skippedStops;
    }

    public BigDecimal getWeightKg() {
        return weightKg;
    }

    public void setWeightKg(BigDecimal weightKg) {
        this.weightKg = weightKg;
    }
}
