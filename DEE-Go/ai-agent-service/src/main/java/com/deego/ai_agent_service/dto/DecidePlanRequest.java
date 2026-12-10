package com.deego.ai_agent_service.dto;

public class DecidePlanRequest {

    private Long decidedByUserId;
    private Boolean anotherSuggestion;
    private Integer suggestionIndex;

    public Long getDecidedByUserId() {
        return decidedByUserId;
    }

    public void setDecidedByUserId(Long decidedByUserId) {
        this.decidedByUserId = decidedByUserId;
    }

    public Boolean getAnotherSuggestion() {
        return anotherSuggestion;
    }

    public void setAnotherSuggestion(Boolean anotherSuggestion) {
        this.anotherSuggestion = anotherSuggestion;
    }

    public Integer getSuggestionIndex() {
        return suggestionIndex;
    }

    public void setSuggestionIndex(Integer suggestionIndex) {
        this.suggestionIndex = suggestionIndex;
    }
}