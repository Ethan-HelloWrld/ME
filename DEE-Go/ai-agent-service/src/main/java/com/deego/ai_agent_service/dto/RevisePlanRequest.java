package com.deego.ai_agent_service.dto;

import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public class RevisePlanRequest {

    @NotEmpty
    private List<String> trackingNos;

    public List<String> getTrackingNos() {
        return trackingNos;
    }

    public void setTrackingNos(List<String> trackingNos) {
        this.trackingNos = trackingNos;
    }
}
