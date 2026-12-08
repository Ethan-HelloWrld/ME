package com.deego.routing_service.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public class MapStopResponse {

    private int sequenceNo;
    private String trackingNo;
    private LocalDateTime plannedEta;
    private String stopStatus;
    private BigDecimal lng;
    private BigDecimal lat;

    public int getSequenceNo() {
        return sequenceNo;
    }

    public void setSequenceNo(int sequenceNo) {
        this.sequenceNo = sequenceNo;
    }

    public String getTrackingNo() {
        return trackingNo;
    }

    public void setTrackingNo(String trackingNo) {
        this.trackingNo = trackingNo;
    }

    public LocalDateTime getPlannedEta() {
        return plannedEta;
    }

    public void setPlannedEta(LocalDateTime plannedEta) {
        this.plannedEta = plannedEta;
    }

    public String getStopStatus() {
        return stopStatus;
    }

    public void setStopStatus(String stopStatus) {
        this.stopStatus = stopStatus;
    }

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