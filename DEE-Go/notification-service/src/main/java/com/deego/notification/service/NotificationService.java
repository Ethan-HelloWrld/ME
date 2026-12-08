package com.deego.notification.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.notification.domain.NotificationOutbox;
import com.deego.notification.dto.CreateNotificationRequest;
import com.deego.notification.dto.NotificationResponse;
import com.deego.notification.mapper.NotificationOutboxMapper;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class NotificationService {

    private static final Set<String> CHANNELS = Set.of("SMS", "EMAIL", "WS", "WEBHOOK");

    private final NotificationOutboxMapper outboxMapper;

    public NotificationService(NotificationOutboxMapper outboxMapper) {
        this.outboxMapper = outboxMapper;
    }

    public NotificationResponse record(CreateNotificationRequest request) {
        String channel = request.getChannel().trim().toUpperCase(Locale.ROOT);
        if (!CHANNELS.contains(channel)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid channel");
        }
        LocalDateTime now = LocalDateTime.now();
        NotificationOutbox row = new NotificationOutbox();
        row.setChannel(channel);
        row.setTarget(request.getTarget().trim());
        row.setTemplateKey(request.getTemplateKey());
        row.setPayloadJson(request.getPayloadJson());
        row.setStatus("SENT");
        row.setCreatedAt(now);
        row.setSentAt(now);
        outboxMapper.insert(row);
        return toResponse(row);
    }

    public List<NotificationResponse> list(String target) {
        if (target == null || target.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "target is required");
        }
        return outboxMapper.selectList(
                new LambdaQueryWrapper<NotificationOutbox>()
                        .eq(NotificationOutbox::getTarget, target.trim())
                        .orderByAsc(NotificationOutbox::getId))
                .stream()
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    private NotificationResponse toResponse(NotificationOutbox row) {
        NotificationResponse response = new NotificationResponse();
        response.setId(row.getId());
        response.setChannel(row.getChannel());
        response.setTarget(row.getTarget());
        response.setTemplateKey(row.getTemplateKey());
        response.setPayloadJson(row.getPayloadJson());
        response.setStatus(row.getStatus());
        response.setCreatedAt(row.getCreatedAt());
        response.setSentAt(row.getSentAt());
        return response;
    }
}
