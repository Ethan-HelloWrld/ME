package com.deego.user.dto;

import jakarta.validation.constraints.NotNull;

public class MoveAccountRequest {

    @NotNull
    private Long branchId;
    private Long replacementUserId;

    public Long getBranchId() {
        return branchId;
    }

    public void setBranchId(Long branchId) {
        this.branchId = branchId;
    }

    public Long getReplacementUserId() {
        return replacementUserId;
    }

    public void setReplacementUserId(Long replacementUserId) {
        this.replacementUserId = replacementUserId;
    }
}
