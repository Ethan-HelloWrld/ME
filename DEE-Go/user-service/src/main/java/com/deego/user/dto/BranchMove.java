package com.deego.user.dto;

import jakarta.validation.constraints.NotNull;

public class BranchMove {

    @NotNull
    private Long userId;
    @NotNull
    private Long branchId;

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public Long getBranchId() {
        return branchId;
    }

    public void setBranchId(Long branchId) {
        this.branchId = branchId;
    }
}
