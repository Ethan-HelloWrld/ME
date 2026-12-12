package com.deego.user.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.List;

public class DeleteBranchRequest {

    @NotBlank
    private String outcome;
    @Valid
    private List<BranchMove> moves;

    public String getOutcome() {
        return outcome;
    }

    public void setOutcome(String outcome) {
        this.outcome = outcome;
    }

    public List<BranchMove> getMoves() {
        return moves;
    }

    public void setMoves(List<BranchMove> moves) {
        this.moves = moves;
    }
}
