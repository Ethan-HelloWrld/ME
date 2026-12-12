package com.deego.user.service;

public class CourierPlacement {

    private final Long userId;
    private final Long organizationId;
    private final Long branchId;

    public CourierPlacement(Long userId, Long organizationId, Long branchId) {
        this.userId = userId;
        this.organizationId = organizationId;
        this.branchId = branchId;
    }

    public Long getUserId() {
        return userId;
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public Long getBranchId() {
        return branchId;
    }
}
