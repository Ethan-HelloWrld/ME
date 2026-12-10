package com.deego.ai_agent_service.domain;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;

@TableName("delay_plan")
public class DelayPlan {

    @TableId(type = IdType.AUTO)
    private Long id;
    private Long incidentId;
    private String rankedParcelsJson;
    private String assignmentsJson;
    private String suggestionsJson;
    private Integer selectedSuggestion;
    private String source;
    private Long proposedRouteId;
    private String draftMessagesJson;
    private String status;
    private LocalDateTime createdAt;
    private LocalDateTime decidedAt;
    private Long decidedByUserId;
    private LocalDateTime restoredAt;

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

    public String getRankedParcelsJson() {
        return rankedParcelsJson;
    }

    public void setRankedParcelsJson(String rankedParcelsJson) {
        this.rankedParcelsJson = rankedParcelsJson;
    }

    public String getAssignmentsJson() {
        return assignmentsJson;
    }

    public void setAssignmentsJson(String assignmentsJson) {
        this.assignmentsJson = assignmentsJson;
    }

    public String getSuggestionsJson() {
        return suggestionsJson;
    }

    public void setSuggestionsJson(String suggestionsJson) {
        this.suggestionsJson = suggestionsJson;
    }

    public Integer getSelectedSuggestion() {
        return selectedSuggestion;
    }

    public void setSelectedSuggestion(Integer selectedSuggestion) {
        this.selectedSuggestion = selectedSuggestion;
    }

    public String getSource() {
        return source;
    }

    public void setSource(String source) {
        this.source = source;
    }

    public Long getProposedRouteId() {
        return proposedRouteId;
    }

    public void setProposedRouteId(Long proposedRouteId) {
        this.proposedRouteId = proposedRouteId;
    }

    public String getDraftMessagesJson() {
        return draftMessagesJson;
    }

    public void setDraftMessagesJson(String draftMessagesJson) {
        this.draftMessagesJson = draftMessagesJson;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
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

    public LocalDateTime getRestoredAt() {
        return restoredAt;
    }

    public void setRestoredAt(LocalDateTime restoredAt) {
        this.restoredAt = restoredAt;
    }
}