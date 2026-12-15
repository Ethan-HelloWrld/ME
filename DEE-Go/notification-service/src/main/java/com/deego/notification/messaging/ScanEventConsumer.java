package com.deego.notification.messaging;

import com.deego.notification.service.NotificationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.apache.rocketmq.client.consumer.DefaultMQPushConsumer;
import org.apache.rocketmq.client.consumer.listener.ConsumeConcurrentlyStatus;
import org.apache.rocketmq.client.consumer.listener.MessageListenerConcurrently;
import org.apache.rocketmq.common.message.MessageExt;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Writes the in-app message for a scan published on parcel-status-changed.
 * An empty name-server address leaves this service idle. Scans then use the direct call.
 */
@Component
public class ScanEventConsumer {

    static final String TOPIC = "parcel-status-changed";

    private static final Logger log = LoggerFactory.getLogger(ScanEventConsumer.class);

    private final NotificationService notificationService;
    private final ObjectMapper objectMapper;
    private final String namesrv;
    private DefaultMQPushConsumer consumer;

    public ScanEventConsumer(NotificationService notificationService,
                             ObjectMapper objectMapper,
                             @Value("${rocketmq.namesrv:}") String namesrv) {
        this.notificationService = notificationService;
        this.objectMapper = objectMapper;
        this.namesrv = namesrv == null ? "" : namesrv.trim();
    }

    @PostConstruct
    public void start() {
        if (namesrv.isEmpty()) {
            return;
        }
        DefaultMQPushConsumer created = new DefaultMQPushConsumer("notification-scan");
        created.setNamesrvAddr(namesrv);
        created.setVipChannelEnabled(false);
        created.setConsumeThreadMin(1);
        created.setConsumeThreadMax(2);
        try {
            created.subscribe(TOPIC, "*");
            created.registerMessageListener((MessageListenerConcurrently) (msgs, context) -> onMessages(msgs));
            created.start();
            consumer = created;
            log.info("Listening for {} on {}", TOPIC, namesrv);
        } catch (Exception ex) {
            log.warn("RocketMQ at {} is not available: {}", namesrv, ex.toString());
            created.shutdown();
        }
    }

    private ConsumeConcurrentlyStatus onMessages(List<MessageExt> messages) {
        for (MessageExt message : messages) {
            try {
                store(message.getBody());
            } catch (RuntimeException ex) {
                log.warn("Could not store a scan event: {}", ex.toString());
                return ConsumeConcurrentlyStatus.RECONSUME_LATER;
            }
        }
        return ConsumeConcurrentlyStatus.CONSUME_SUCCESS;
    }

    private void store(byte[] body) {
        String json = new String(body, StandardCharsets.UTF_8);
        JsonNode node;
        try {
            node = objectMapper.readTree(json);
        } catch (Exception ex) {
            log.warn("Ignored a scan event that is not JSON: {}", ex.toString());
            return;
        }
        String trackingNo = node.path("trackingNo").asText("");
        String eventType = node.path("eventType").asText("");
        if (trackingNo.isBlank() || eventType.isBlank()) {
            log.warn("Ignored a scan event without a tracking number and event type");
            return;
        }
        notificationService.recordScan(trackingNo, eventType, json);
    }

    @PreDestroy
    public void shutdown() {
        if (consumer != null) {
            consumer.shutdown();
        }
    }
}
