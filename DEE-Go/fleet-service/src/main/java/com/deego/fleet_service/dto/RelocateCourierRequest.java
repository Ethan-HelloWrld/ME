package com.deego.fleet_service.dto;

import jakarta.validation.constraints.NotNull;

public class RelocateCourierRequest {

    @NotNull
    private Long userId;
    private Long organizationId;
    @NotNull
    private Long branchId;

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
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
}
