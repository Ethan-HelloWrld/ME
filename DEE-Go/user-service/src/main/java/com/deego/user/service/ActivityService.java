package com.deego.user.service;

import com.deego.user.domain.ActivityEvent;
import com.deego.user.mapper.ActivityEventMapper;
import java.time.LocalDateTime;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ActivityService {

    private final ActivityEventMapper activityMapper;

    public ActivityService(ActivityEventMapper activityMapper) {
        this.activityMapper = activityMapper;
    }

    public void record(Long organizationId, Long branchId, Long actorUserId, String teamRole,
            String action, String targetType, String targetId, String detail) {
        String storedAction = required(action, 64, "Action is required");
        String storedTarget = required(targetType, 32, "A target is required");
        ActivityEvent event = new ActivityEvent();
        event.setOccurredAt(LocalDateTime.now());
        event.setOrganizationId(organizationId);
        event.setBranchId(branchId);
        event.setActorUserId(actorUserId);
        event.setTeamRole(clip(teamRole, 16));
        event.setAction(storedAction);
        event.setTargetType(storedTarget);
        event.setTargetId(clip(targetId, 64));
        event.setDetail(clip(detail, 255));
        activityMapper.insert(event);
    }

    private String required(String value, int max, String message) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
        }
        String trimmed = value.trim();
        if (trimmed.length() > max) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
        }
        return trimmed;
    }

    private String clip(String value, int max) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        if (trimmed.length() <= max) {
            return trimmed;
        }
        return trimmed.substring(0, max);
    }
}
