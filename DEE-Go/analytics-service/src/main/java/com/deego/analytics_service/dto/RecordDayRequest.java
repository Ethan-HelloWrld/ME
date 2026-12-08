package com.deego.analytics_service.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public class RecordDayRequest {

    @NotNull
    private LocalDate day;
    @Valid
    @NotNull
    private DeliveryCounts delivery;
    @Valid
    @NotNull
    private FleetCounts fleet;
    @Valid
    @NotNull
    private WarehouseCounts warehouse;

    public LocalDate getDay() {
        return day;
    }

    public void setDay(LocalDate day) {
        this.day = day;
    }

    public DeliveryCounts getDelivery() {
        return delivery;
    }

    public void setDelivery(DeliveryCounts delivery) {
        this.delivery = delivery;
    }

    public FleetCounts getFleet() {
        return fleet;
    }

    public void setFleet(FleetCounts fleet) {
        this.fleet = fleet;
    }

    public WarehouseCounts getWarehouse() {
        return warehouse;
    }

    public void setWarehouse(WarehouseCounts warehouse) {
        this.warehouse = warehouse;
    }

    public static class DeliveryCounts {
        @NotNull
        @Min(0)
        private Integer delivered;
        @NotNull
        @Min(0)
        private Integer onTime;
        @NotNull
        @Min(0)
        private Integer late;
        @NotNull
        @Min(0)
        private Integer failed;

        public Integer getDelivered() {
            return delivered;
        }

        public void setDelivered(Integer delivered) {
            this.delivered = delivered;
        }

        public Integer getOnTime() {
            return onTime;
        }

        public void setOnTime(Integer onTime) {
            this.onTime = onTime;
        }

        public Integer getLate() {
            return late;
        }

        public void setLate(Integer late) {
            this.late = late;
        }

        public Integer getFailed() {
            return failed;
        }

        public void setFailed(Integer failed) {
            this.failed = failed;
        }
    }

    public static class FleetCounts {
        @NotNull
        @Min(0)
        private Integer activeCouriers;
        @NotNull
        @Min(0)
        private Integer stopsCompleted;
        @NotNull
        @Min(0)
        private Integer incidents;

        public Integer getActiveCouriers() {
            return activeCouriers;
        }

        public void setActiveCouriers(Integer activeCouriers) {
            this.activeCouriers = activeCouriers;
        }

        public Integer getStopsCompleted() {
            return stopsCompleted;
        }

        public void setStopsCompleted(Integer stopsCompleted) {
            this.stopsCompleted = stopsCompleted;
        }

        public Integer getIncidents() {
            return incidents;
        }

        public void setIncidents(Integer incidents) {
            this.incidents = incidents;
        }
    }

    public static class WarehouseCounts {
        @NotNull
        @Min(0)
        private Integer arrived;
        @NotNull
        @Min(0)
        private Integer sorted;
        @NotNull
        @Min(0)
        private Integer backlogPeak;

        public Integer getArrived() {
            return arrived;
        }

        public void setArrived(Integer arrived) {
            this.arrived = arrived;
        }

        public Integer getSorted() {
            return sorted;
        }

        public void setSorted(Integer sorted) {
            this.sorted = sorted;
        }

        public Integer getBacklogPeak() {
            return backlogPeak;
        }

        public void setBacklogPeak(Integer backlogPeak) {
            this.backlogPeak = backlogPeak;
        }
    }
}