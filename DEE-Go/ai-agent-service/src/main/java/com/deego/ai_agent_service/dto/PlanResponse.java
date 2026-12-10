package com.deego.ai_agent_service.dto;

import java.time.LocalDateTime;
import java.util.List;

public class PlanResponse {

    private Long id;
    private Long incidentId;
    private String status;
    private List<RankedParcel> rankedParcels;
    private List<DraftMessage> draftMessages;
    private Long proposedRouteId;
    private String source;
    private List<List<RankedParcel>> suggestions;
    private Integer selectedSuggestion;
    private LocalDateTime createdAt;
    private LocalDateTime decidedAt;
    private Long decidedByUserId;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getIncidentId() {
        return incidentId;
    }

    public void setIncidentId(Long incidentId) {
        this.incidentId = incidentId;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public List<RankedParcel> getRankedParcels() {
        return rankedParcels;
    }

    public void setRankedParcels(List<RankedParcel> rankedParcels) {
        this.rankedParcels = rankedParcels;
    }

    public List<DraftMessage> getDraftMessages() {
        return draftMessages;
    }

    public void setDraftMessages(List<DraftMessage> draftMessages) {
        this.draftMessages = draftMessages;
    }

    public Long getProposedRouteId() {
        return proposedRouteId;
    }

    public void setProposedRouteId(Long proposedRouteId) {
        this.proposedRouteId = proposedRouteId;
    }

    public String getSource() {
        return source;
    }

    public void setSource(String source) {
        this.source = source;
    }

    public List<List<RankedParcel>> getSuggestions() {
        return suggestions;
    }

    public void setSuggestions(List<List<RankedParcel>> suggestions) {
        this.suggestions = suggestions;
    }

    public Integer getSelectedSuggestion() {
        return selectedSuggestion;
    }

    public void setSelectedSuggestion(Integer selectedSuggestion) {
        this.selectedSuggestion = selectedSuggestion;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getDecidedAt() {
        return decidedAt;
    }

    public void setDecidedAt(LocalDateTime decidedAt) {
        this.decidedAt = decidedAt;
    }

    public Long getDecidedByUserId() {
        return decidedByUserId;
    }

    public void setDecidedByUserId(Long decidedByUserId) {
        this.decidedByUserId = decidedByUserId;
    }
}