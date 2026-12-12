package com.deego.fleet_service.dto;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

public class DelaySummaryResponse {

    private LocalDate day;
    private int incidents;
    private int minutes;
    private int activeCouriers;
    private List<ReasonCount> reasons = new ArrayList<>();

    public LocalDate getDay() {
        return day;
    }

    public void setDay(LocalDate day) {
        this.day = day;
    }

    public int getIncidents() {
        return incidents;
    }

    public void setIncidents(int incidents) {
        this.incidents = incidents;
    }

    public int getMinutes() {
        return minutes;
    }

    public void setMinutes(int minutes) {
        this.minutes = minutes;
    }

    public int getActiveCouriers() {
        return activeCouriers;
    }

    public void setActiveCouriers(int activeCouriers) {
        this.activeCouriers = activeCouriers;
    }

    public List<ReasonCount> getReasons() {
        return reasons;
    }

    public void setReasons(List<ReasonCount> reasons) {
        this.reasons = reasons;
    }

    public static class ReasonCount {
        private String reason;
        private int count;
        private int minutes;

        public String getReason() {
            return reason;
        }

        public void setReason(String reason) {
            this.reason = reason;
        }

        public int getCount() {
            return count;
        }

        public void setCount(int count) {
            this.count = count;
        }

        public int getMinutes() {
            return minutes;
        }

        public void setMinutes(int minutes) {
            this.minutes = minutes;
        }
    }
}
