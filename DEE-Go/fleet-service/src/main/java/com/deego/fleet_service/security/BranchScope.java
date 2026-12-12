package com.deego.fleet_service.security;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public final class BranchScope {

    private BranchScope() {
    }

    public static Long writeBranch(String teamRole, Long callerBranch, Long requestedBranch) {
        return writeBranch(teamRole, callerBranch, requestedBranch, false);
    }

    public static Long writeBranch(String teamRole, Long callerBranch, Long requestedBranch, boolean allowCourier) {
        if (teamRole == null || teamRole.isBlank()) {
            return requestedBranch;
        }
        String role = teamRole.trim().toUpperCase();
        boolean allowed = "OWNER".equals(role) || "MANAGER".equals(role) || "STAFF".equals(role)
                || (allowCourier && "COURIER".equals(role));
        if (!allowed) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        if (callerBranch == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        if (requestedBranch != null && !requestedBranch.equals(callerBranch)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        return callerBranch;
    }

    public static Long readBranch(String teamRole, Long callerBranch, Long requestedBranch) {
        if (teamRole == null || teamRole.isBlank()) {
            if (requestedBranch == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Branch is required");
            }
            return requestedBranch;
        }
        if (callerBranch == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
        }
        if (requestedBranch == null || requestedBranch.equals(callerBranch)) {
            return callerBranch;
        }
        if ("OWNER".equals(teamRole.trim().toUpperCase())) {
            return requestedBranch;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
    }

    public static void checkRead(String teamRole, Long callerBranch, Long recordBranch) {
        if (teamRole == null || teamRole.isBlank() || recordBranch == null) {
            return;
        }
        if ("OWNER".equals(teamRole.trim().toUpperCase())) {
            return;
        }
        if (recordBranch.equals(callerBranch)) {
            return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
    }

    public static void checkWrite(String teamRole, Long callerBranch, Long recordBranch) {
        if (teamRole == null || teamRole.isBlank() || recordBranch == null) {
            return;
        }
        if (recordBranch.equals(callerBranch)) {
            return;
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed for this branch");
    }
}
