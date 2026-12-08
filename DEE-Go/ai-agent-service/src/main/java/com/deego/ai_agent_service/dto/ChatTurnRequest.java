package com.deego.ai_agent_service.dto;

import jakarta.validation.constraints.NotBlank;

public class ChatTurnRequest {

    private String mode;
    @NotBlank
    private String message;

    public String getMode() {
        return mode;
    }

    public void setMode(String mode) {
        this.mode = mode;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}