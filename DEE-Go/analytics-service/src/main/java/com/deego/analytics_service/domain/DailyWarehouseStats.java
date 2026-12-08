package com.deego.analytics_service.domain;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDate;

@TableName("daily_warehouse_stats")
public class DailyWarehouseStats {

    @TableId(type = IdType.INPUT)
    private LocalDate day;
    private Integer arrived;
    private Integer sorted;
    private Integer backlogPeak;

    public LocalDate getDay() {
        return day;
    }

    public void setDay(LocalDate day) {
        this.day = day;
    }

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