package com.deego.notification.dto;

import jakarta.validation.constraints.NotBlank;

public class QueueWebhookRequest {

    @NotBlank
    private String eventType;
    @NotBlank
    private String payloadJson;

    public String getEventType() {
        return eventType;
    }

    public void setEventType(String eventType) {
        this.eventType = eventType;
    }

    public String getPayloadJson() {
        return payloadJson;
    }

    public void setPayloadJson(String payloadJson) {
        this.payloadJson = payloadJson;
    }
}
