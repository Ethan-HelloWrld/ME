package com.deego.analytics_service.controller;

import com.deego.analytics_service.dto.DayReportResponse;
import com.deego.analytics_service.dto.DerivedDayResponse;
import com.deego.analytics_service.dto.RecordDayRequest;
import com.deego.analytics_service.service.AnalyticsService;
import jakarta.validation.Valid;
import java.time.LocalDate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/analytics/days")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @PostMapping
    public DayReportResponse record(@Valid @RequestBody RecordDayRequest request) {
        return analyticsService.record(request);
    }

    @GetMapping("/{day}")
    public DayReportResponse report(@PathVariable LocalDate day) {
        return analyticsService.report(day);
    }

    @GetMapping("/{day}/derived")
    public DerivedDayResponse derived(@PathVariable LocalDate day) {
        return analyticsService.derived(day);
    }
}