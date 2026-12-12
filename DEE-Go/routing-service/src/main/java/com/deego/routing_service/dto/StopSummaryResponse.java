package com.deego.routing_service.dto;

import java.time.LocalDate;

public class StopSummaryResponse {

    private LocalDate day;
    private int stopsCompleted;

    public LocalDate getDay() {
        return day;
    }

    public void setDay(LocalDate day) {
        this.day = day;
    }

    public int getStopsCompleted() {
        return stopsCompleted;
    }

    public void setStopsCompleted(int stopsCompleted) {
        this.stopsCompleted = stopsCompleted;
    }
}
