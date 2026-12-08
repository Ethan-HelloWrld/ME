package com.deego.analytics_service.service;

import com.deego.analytics_service.domain.DailyDeliveryStats;
import com.deego.analytics_service.domain.DailyFleetStats;
import com.deego.analytics_service.domain.DailyWarehouseStats;
import com.deego.analytics_service.dto.DayReportResponse;
import com.deego.analytics_service.dto.RecordDayRequest;
import com.deego.analytics_service.mapper.DailyDeliveryStatsMapper;
import com.deego.analytics_service.mapper.DailyFleetStatsMapper;
import com.deego.analytics_service.mapper.DailyWarehouseStatsMapper;
import java.time.LocalDate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AnalyticsService {

    private final DailyDeliveryStatsMapper deliveryMapper;
    private final DailyFleetStatsMapper fleetMapper;
    private final DailyWarehouseStatsMapper warehouseMapper;

    public AnalyticsService(DailyDeliveryStatsMapper deliveryMapper,
            DailyFleetStatsMapper fleetMapper,
            DailyWarehouseStatsMapper warehouseMapper) {
        this.deliveryMapper = deliveryMapper;
        this.fleetMapper = fleetMapper;
        this.warehouseMapper = warehouseMapper;
    }

    @Transactional
    public DayReportResponse record(RecordDayRequest request) {
        LocalDate day = request.getDay();
        DailyDeliveryStats delivery = deliveryMapper.selectById(day);
        if (delivery == null) {
            delivery = new DailyDeliveryStats();
            delivery.setDay(day);
            copyDelivery(delivery, request.getDelivery());
            deliveryMapper.insert(delivery);
        } else {
            copyDelivery(delivery, request.getDelivery());
            deliveryMapper.updateById(delivery);
        }
        DailyFleetStats fleet = fleetMapper.selectById(day);
        if (fleet == null) {
            fleet = new DailyFleetStats();
            fleet.setDay(day);
            copyFleet(fleet, request.getFleet());
            fleetMapper.insert(fleet);
        } else {
            copyFleet(fleet, request.getFleet());
            fleetMapper.updateById(fleet);
        }
        DailyWarehouseStats warehouse = warehouseMapper.selectById(day);
        if (warehouse == null) {
            warehouse = new DailyWarehouseStats();
            warehouse.setDay(day);
            copyWarehouse(warehouse, request.getWarehouse());
            warehouseMapper.insert(warehouse);
        } else {
            copyWarehouse(warehouse, request.getWarehouse());
            warehouseMapper.updateById(warehouse);
        }
        return report(day);
    }

    public DayReportResponse report(LocalDate day) {
        DailyDeliveryStats delivery = deliveryMapper.selectById(day);
        DailyFleetStats fleet = fleetMapper.selectById(day);
        DailyWarehouseStats warehouse = warehouseMapper.selectById(day);
        if (delivery == null || fleet == null || warehouse == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No report for that day");
        }
        DayReportResponse response = new DayReportResponse();
        response.setDay(day);
        response.setDelivery(toDelivery(delivery));
        response.setFleet(toFleet(fleet));
        response.setWarehouse(toWarehouse(warehouse));
        return response;
    }

    private void copyDelivery(DailyDeliveryStats row, RecordDayRequest.DeliveryCounts counts) {
        row.setDelivered(counts.getDelivered());
        row.setOnTime(counts.getOnTime());
        row.setLate(counts.getLate());
        row.setFailed(counts.getFailed());
    }

    private void copyFleet(DailyFleetStats row, RecordDayRequest.FleetCounts counts) {
        row.setActiveCouriers(counts.getActiveCouriers());
        row.setStopsCompleted(counts.getStopsCompleted());
        row.setIncidents(counts.getIncidents());
    }

    private void copyWarehouse(DailyWarehouseStats row, RecordDayRequest.WarehouseCounts counts) {
        row.setArrived(counts.getArrived());
        row.setSorted(counts.getSorted());
        row.setBacklogPeak(counts.getBacklogPeak());
    }

    private RecordDayRequest.DeliveryCounts toDelivery(DailyDeliveryStats row) {
        RecordDayRequest.DeliveryCounts counts = new RecordDayRequest.DeliveryCounts();
        counts.setDelivered(row.getDelivered());
        counts.setOnTime(row.getOnTime());
        counts.setLate(row.getLate());
        counts.setFailed(row.getFailed());
        return counts;
    }

    private RecordDayRequest.FleetCounts toFleet(DailyFleetStats row) {
        RecordDayRequest.FleetCounts counts = new RecordDayRequest.FleetCounts();
        counts.setActiveCouriers(row.getActiveCouriers());
        counts.setStopsCompleted(row.getStopsCompleted());
        counts.setIncidents(row.getIncidents());
        return counts;
    }

    private RecordDayRequest.WarehouseCounts toWarehouse(DailyWarehouseStats row) {
        RecordDayRequest.WarehouseCounts counts = new RecordDayRequest.WarehouseCounts();
        counts.setArrived(row.getArrived());
        counts.setSorted(row.getSorted());
        counts.setBacklogPeak(row.getBacklogPeak());
        return counts;
    }
}