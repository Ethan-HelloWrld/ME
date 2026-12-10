package com.deego.ai_agent_service.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

public class CreatePlanRequest {

    @NotNull
    private Long incidentId;
    @NotBlank
    private String reason;
    @NotEmpty
    private List<String> trackingNos;
    private Boolean manual;

    public Long getIncidentId() {
        return incidentId;
    }

    public void setIncidentId(Long incidentId) {
        this.incidentId = incidentId;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public List<String> getTrackingNos() {
        return trackingNos;
    }

    public void setTrackingNos(List<String> trackingNos) {
        this.trackingNos = trackingNos;
    }

    public Boolean getManual() {
        return manual;
    }

    public void setManual(Boolean manual) {
        this.manual = manual;
    }
}