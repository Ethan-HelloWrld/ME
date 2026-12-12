package com.deego.routing_service.dto;

import java.time.LocalDate;
import java.util.List;

public class ProposalResponse {

    private Long id;
    private Long delayPlanId;
    private Long courierId;
    private Long organizationId;
    private Long branchId;
    private LocalDate serviceDate;
    private String status;
    private String polyline;
    private List<String> trackingNos;
    private Long routeId;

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

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public Long getBranchId() {
        return branchId;
    }

    public void setBranchId(Long branchId) {
        this.branchId = branchId;
    }

    public LocalDate getServiceDate() {
        return serviceDate;
    }

    public void setServiceDate(LocalDate serviceDate) {
        this.serviceDate = serviceDate;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getPolyline() {
        return polyline;
    }

    public void setPolyline(String polyline) {
        this.polyline = polyline;
    }

    public List<String> getTrackingNos() {
        return trackingNos;
    }

    public void setTrackingNos(List<String> trackingNos) {
        this.trackingNos = trackingNos;
    }

    public Long getRouteId() {
        return routeId;
    }

    public void setRouteId(Long routeId) {
        this.routeId = routeId;
    }
}