package com.deego.shipment.dto;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

public class DaySummaryResponse {

    private LocalDate day;
    private int delivered;
    private int onTime;
    private int late;
    private int failed;
    private List<String> lateTrackingNos = new ArrayList<>();

    public LocalDate getDay() {
        return day;
    }

    public void setDay(LocalDate day) {
        this.day = day;
    }

    public int getDelivered() {
        return delivered;
    }

    public void setDelivered(int delivered) {
        this.delivered = delivered;
    }

    public int getOnTime() {
        return onTime;
    }

    public void setOnTime(int onTime) {
        this.onTime = onTime;
    }

    public int getLate() {
        return late;
    }

    public void setLate(int late) {
        this.late = late;
    }

    public int getFailed() {
        return failed;
    }

    public void setFailed(int failed) {
        this.failed = failed;
    }

    public List<String> getLateTrackingNos() {
        return lateTrackingNos;
    }

    public void setLateTrackingNos(List<String> lateTrackingNos) {
        this.lateTrackingNos = lateTrackingNos;
    }
}
