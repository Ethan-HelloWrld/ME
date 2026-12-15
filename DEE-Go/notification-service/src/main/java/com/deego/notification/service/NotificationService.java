package com.deego.notification.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.notification.domain.NotificationOutbox;
import com.deego.notification.dto.CreateNotificationRequest;
import com.deego.notification.dto.NotificationResponse;
import com.deego.notification.mail.SesMailSender;
import com.deego.notification.mapper.NotificationOutboxMapper;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private static final Set<String> CHANNELS = Set.of("SMS", "EMAIL", "WS", "WEBHOOK");

    private final NotificationOutboxMapper outboxMapper;
    private final SesMailSender mailSender;

    public NotificationService(NotificationOutboxMapper outboxMapper, SesMailSender mailSender) {
        this.outboxMapper = outboxMapper;
        this.mailSender = mailSender;
    }

    public void recordScan(String trackingNo, String eventType, String payloadJson) {
        String templateKey = "SCAN_" + eventType.trim();
        String target = trackingNo.trim();
        Long existing = outboxMapper.selectCount(new LambdaQueryWrapper<NotificationOutbox>()
                .eq(NotificationOutbox::getChannel, "WS")
                .eq(NotificationOutbox::getTarget, target)
                .eq(NotificationOutbox::getTemplateKey, templateKey)
                .eq(NotificationOutbox::getPayloadJson, payloadJson));
        if (existing != null && existing > 0) {
            return;
        }
        CreateNotificationRequest request = new CreateNotificationRequest();
        request.setChannel("WS");
        request.setTarget(target);
        request.setTemplateKey(templateKey);
        request.setPayloadJson(payloadJson);
        record(request);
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
        row.setCreatedAt(now);
        if ("EMAIL".equals(channel)) {
            deliverEmail(row, now);
        } else {
            row.setStatus("SENT");
            row.setSentAt(now);
        }
        outboxMapper.insert(row);
        return toResponse(row);
    }

    private void deliverEmail(NotificationOutbox row, LocalDateTime now) {
        String subject = row.getTemplateKey() == null || row.getTemplateKey().isBlank()
                ? "DEE-Go"
                : row.getTemplateKey();
        try {
            mailSender.send(row.getTarget(), subject, row.getPayloadJson());
            row.setStatus("SENT");
            row.setSentAt(now);
        } catch (RuntimeException ex) {
            log.warn("Email to {} was not accepted: {}", row.getTarget(), ex.toString());
            row.setStatus("FAILED");
        }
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
