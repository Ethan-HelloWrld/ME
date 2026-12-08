package com.deego.analytics_service.dto;

import java.time.LocalDate;

public class DayReportResponse {

    private LocalDate day;
    private RecordDayRequest.DeliveryCounts delivery;
    private RecordDayRequest.FleetCounts fleet;
    private RecordDayRequest.WarehouseCounts warehouse;

    public LocalDate getDay() {
        return day;
    }

    public void setDay(LocalDate day) {
        this.day = day;
    }

    public RecordDayRequest.DeliveryCounts getDelivery() {
        return delivery;
    }

    public void setDelivery(RecordDayRequest.DeliveryCounts delivery) {
        this.delivery = delivery;
    }

    public RecordDayRequest.FleetCounts getFleet() {
        return fleet;
    }

    public void setFleet(RecordDayRequest.FleetCounts fleet) {
        this.fleet = fleet;
    }

    public RecordDayRequest.WarehouseCounts getWarehouse() {
        return warehouse;
    }

    public void setWarehouse(RecordDayRequest.WarehouseCounts warehouse) {
        this.warehouse = warehouse;
    }
}