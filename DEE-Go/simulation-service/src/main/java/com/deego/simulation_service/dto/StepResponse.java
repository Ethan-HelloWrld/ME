package com.deego.simulation_service.dto;

import java.time.LocalDateTime;
import java.util.Map;

public class StepResponse {

    private String beat;
    private LocalDateTime atTime;
    private Map<String, Object> detail;

    public String getBeat() {
        return beat;
    }

    public void setBeat(String beat) {
        this.beat = beat;
    }

    public LocalDateTime getAtTime() {
        return atTime;
    }

    public void setAtTime(LocalDateTime atTime) {
        this.atTime = atTime;
    }

    public Map<String, Object> getDetail() {
        return detail;
    }

    public void setDetail(Map<String, Object> detail) {
        this.detail = detail;
    }
}