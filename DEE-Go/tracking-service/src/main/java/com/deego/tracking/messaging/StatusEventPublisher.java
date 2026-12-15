package com.deego.tracking.messaging;

import com.deego.tracking.domain.TrackingEvent;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import org.apache.rocketmq.client.producer.DefaultMQProducer;
import org.apache.rocketmq.common.message.Message;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Publishes a stored scan. An empty name-server address, or a failed send,
 * leaves the caller to write the in-app message directly.
 */
@Component
public class StatusEventPublisher {

    public static final String TOPIC = "parcel-status-changed";

    private static final Logger log = LoggerFactory.getLogger(StatusEventPublisher.class);

    private final ObjectMapper objectMapper;
    private final String namesrv;
    private DefaultMQProducer producer;
    private boolean unavailable;

    public StatusEventPublisher(ObjectMapper objectMapper,
                                @Value("${rocketmq.namesrv:}") String namesrv) {
        this.objectMapper = objectMapper;
        this.namesrv = namesrv == null ? "" : namesrv.trim();
    }

    public boolean publish(TrackingEvent event) {
        DefaultMQProducer current = producer();
        if (current == null) {
            return false;
        }
        try {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("trackingNo", event.getTrackingNo());
            body.put("eventType", event.getEventType());
            if (event.getFailureReason() != null) {
                body.put("failureReason", event.getFailureReason());
            }
            if (event.getMediaRef() != null) {
                body.put("mediaRef", event.getMediaRef());
            }
            byte[] json = objectMapper.writeValueAsString(body).getBytes(StandardCharsets.UTF_8);
            current.send(new Message(TOPIC, json));
            log.info("Published {} {}", TOPIC, event.getTrackingNo());
            return true;
        } catch (Exception ex) {
            log.warn("Could not publish {} {}: {}", TOPIC, event.getTrackingNo(), ex.toString());
            return false;
        }
    }

    private synchronized DefaultMQProducer producer() {
        if (producer != null || namesrv.isEmpty() || unavailable) {
            return producer;
        }
        DefaultMQProducer created = new DefaultMQProducer("tracking-scan");
        created.setNamesrvAddr(namesrv);
        created.setSendMsgTimeout(3000);
        created.setRetryTimesWhenSendFailed(1);
        created.setVipChannelEnabled(false);
        try {
            created.start();
            producer = created;
            return producer;
        } catch (Exception ex) {
            unavailable = true;
            log.warn("RocketMQ at {} is not available: {}", namesrv, ex.toString());
            created.shutdown();
            return null;
        }
    }

    @PreDestroy
    public void shutdown() {
        if (producer != null) {
            producer.shutdown();
        }
    }
}
