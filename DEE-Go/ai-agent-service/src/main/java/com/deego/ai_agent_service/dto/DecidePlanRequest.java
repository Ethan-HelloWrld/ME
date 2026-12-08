package com.deego.ai_agent_service.dto;

public class DecidePlanRequest {

    private Long decidedByUserId;

    public Long getDecidedByUserId() {
        return decidedByUserId;
    }

    public void setDecidedByUserId(Long decidedByUserId) {
        this.decidedByUserId = decidedByUserId;
    }
}