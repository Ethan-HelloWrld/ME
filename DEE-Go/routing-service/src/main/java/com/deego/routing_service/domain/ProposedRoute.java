package com.deego.routing_service.domain;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;

@TableName("proposed_route")
public class ProposedRoute {

    @TableId(type = IdType.AUTO)
    private Long id;
    private Long delayPlanId;
    private Long courierId;
    private String polyline;
    private String stopsJson;
    private String status;
    private LocalDateTime createdAt;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getDelayPlanId() {
        return delayPlanId;
    }

    public void setDelayPlanId(Long delayPlanId) {
        this.delayPlanId = delayPlanId;
    }

    public Long getCourierId() {
        return courierId;
    }

    public void setCourierId(Long courierId) {
        this.courierId = courierId;
    }

    public String getPolyline() {
        return polyline;
    }

    public void setPolyline(String polyline) {
        this.polyline = polyline;
    }

    public String getStopsJson() {
        return stopsJson;
    }

    public void setStopsJson(String stopsJson) {
        this.stopsJson = stopsJson;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}