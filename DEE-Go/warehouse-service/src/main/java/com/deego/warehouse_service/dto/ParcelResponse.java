package com.deego.warehouse_service.dto;

import java.time.LocalDateTime;

public class ParcelResponse {

    private String trackingNo;
    private boolean arrived;
    private String routeCode;
    private String waveCode;
    private LocalDateTime arrivedAt;
    private LocalDateTime sortedAt;
    private Integer dwellMinutes;

    public String getTrackingNo() {
        return trackingNo;
    }

    public void setTrackingNo(String trackingNo) {
        this.trackingNo = trackingNo;
    }

    public boolean isArrived() {
        return arrived;
    }

    public void setArrived(boolean arrived) {
        this.arrived = arrived;
    }

    public String getRouteCode() {
        return routeCode;
    }

    public void setRouteCode(String routeCode) {
        this.routeCode = routeCode;
    }

    public String getWaveCode() {
        return waveCode;
    }

    public void setWaveCode(String waveCode) {
        this.waveCode = waveCode;
    }

    public LocalDateTime getArrivedAt() {
        return arrivedAt;
    }

    public void setArrivedAt(LocalDateTime arrivedAt) {
        this.arrivedAt = arrivedAt;
    }

    public LocalDateTime getSortedAt() {
        return sortedAt;
    }

    public void setSortedAt(LocalDateTime sortedAt) {
        this.sortedAt = sortedAt;
    }

    public Integer getDwellMinutes() {
        return dwellMinutes;
    }

    public void setDwellMinutes(Integer dwellMinutes) {
        this.dwellMinutes = dwellMinutes;
    }
}