package com.deego.analytics_service.dto;

import java.time.LocalDate;

public class DerivedDayResponse {

    private LocalDate day;
    private int delivered;
    private int onTime;
    private int late;
    private int failed;
    private int activeCouriers;
    private int stopsCompleted;
    private int incidents;
    private int incidentMinutes;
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

    public int getActiveCouriers() {
        return activeCouriers;
    }

    public void setActiveCouriers(int activeCouriers) {
        this.activeCouriers = activeCouriers;
    }

    public int getStopsCompleted() {
        return stopsCompleted;
    }

    public void setStopsCompleted(int stopsCompleted) {
        this.stopsCompleted = stopsCompleted;
    }

    public int getIncidents() {
        return incidents;
    }

    public void setIncidents(int incidents) {
        this.incidents = incidents;
    }

    public int getIncidentMinutes() {
        return incidentMinutes;
    }

    public void setIncidentMinutes(int incidentMinutes) {
        this.incidentMinutes = incidentMinutes;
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
