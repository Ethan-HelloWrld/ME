package com.deego.routing_service.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;

public class CreateProposalRequest {

    @NotNull
    private Long delayPlanId;
    @NotNull
    private Long courierId;
    private Long organizationId;
    private Long branchId;
    @NotNull
    private LocalDate serviceDate;
    @NotEmpty
    private List<String> trackingNos;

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

    public List<String> getTrackingNos() {
        return trackingNos;
    }

    public void setTrackingNos(List<String> trackingNos) {
        this.trackingNos = trackingNos;
    }
}