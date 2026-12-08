package com.deego.analytics_service.domain;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDate;

@TableName("daily_fleet_stats")
public class DailyFleetStats {

    @TableId(type = IdType.INPUT)
    private LocalDate day;
    private Integer activeCouriers;
    private Integer stopsCompleted;
    private Integer incidents;

    public LocalDate getDay() {
        return day;
    }

    public void setDay(LocalDate day) {
        this.day = day;
    }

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