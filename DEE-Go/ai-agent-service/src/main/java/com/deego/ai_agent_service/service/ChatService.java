package com.deego.ai_agent_service.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.deego.ai_agent_service.client.ChatModel;
import com.deego.ai_agent_service.domain.ChatMessage;
import com.deego.ai_agent_service.domain.ChatSession;
import com.deego.ai_agent_service.dto.ChatMessageResponse;
import com.deego.ai_agent_service.dto.ChatResponse;
import com.deego.ai_agent_service.dto.ChatTurnRequest;
import com.deego.ai_agent_service.dto.StartChatRequest;
import com.deego.ai_agent_service.mapper.ChatMessageMapper;
import com.deego.ai_agent_service.mapper.ChatSessionMapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ChatService {

    private static final Set<String> MODES = Set.of("ANSWER", "GUIDE", "PREPARE");
    private static final Pattern TRACKING_NO = Pattern.compile("DG\\d{8}-\\d{4}");

    private final ChatSessionMapper sessionMapper;
    private final ChatMessageMapper messageMapper;
    private final ObjectMapper objectMapper;
    private final RestClient http;
    private final ChatModel chatModel;
    private final String shipmentUrl;
    private final String analyticsUrl;

    public ChatService(ChatSessionMapper sessionMapper,
            ChatMessageMapper messageMapper,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder,
            ChatModel chatModel,
            @Value("${shipment.service-url:http://localhost:8082}") String shipmentUrl,
            @Value("${analytics.service-url:http://localhost:8089}") String analyticsUrl) {
        this.sessionMapper = sessionMapper;
        this.messageMapper = messageMapper;
        this.objectMapper = objectMapper;
        this.http = restClientBuilder.build();
        this.chatModel = chatModel;
        this.shipmentUrl = shipmentUrl;
        this.analyticsUrl = analyticsUrl;
    }

    @Transactional
    public ChatResponse start(StartChatRequest request) {
        ChatSession session = new ChatSession();
        session.setUserId(request.getUserId());
        session.setOrgId(request.getOrganizationId());
        session.setCreatedAt(LocalDateTime.now());
        sessionMapper.insert(session);
        append(session.getId(), mode(request.getMode()), text(request.getMessage()));
        return toResponse(session);
    }

    public ChatResponse chat(Long id) {
        return toResponse(require(id));
    }

    @Transactional
    public ChatResponse say(Long id, ChatTurnRequest request) {
        ChatSession session = require(id);
        String nextMode = request.getMode() == null || request.getMode().isBlank()
                ? currentMode(id)
                : mode(request.getMode());
        append(id, nextMode, text(request.getMessage()));
        return toResponse(session);
    }

    private void append(Long sessionId, String mode, String text) {
        Map<String, Object> trace = new LinkedHashMap<>();
        String answer = reply(mode, text, trace);
        LocalDateTime now = LocalDateTime.now();
        ChatMessage user = new ChatMessage();
        user.setSessionId(sessionId);
        user.setRole("USER");
        user.setContent(text);
        user.setCreatedAt(now);
        messageMapper.insert(user);
        ChatMessage assistant = new ChatMessage();
        assistant.setSessionId(sessionId);
        assistant.setRole("ASSISTANT");
        assistant.setContent(answer);
        assistant.setToolTraceJson(writeJson(trace));
        assistant.setCreatedAt(now);
        messageMapper.insert(assistant);
    }

    private String reply(String mode, String text, Map<String, Object> trace) {
        trace.put("mode", mode);
        if ("GUIDE".equals(mode)) {
            return "Do this yourself in the console. You asked: " + text;
        }
        if ("PREPARE".equals(mode)) {
            return "Here is a draft. Confirm it before anything is submitted. You asked: " + text;
        }
        Understood ask = understand(text);
        trace.put("source", ask.source);
        if ("SHIPMENT_STATUS".equals(ask.action)) {
            trace.put("action", ask.action);
            trace.put("trackingNo", ask.trackingNo);
            return shipmentStatus(ask.trackingNo);
        }
        if ("LATE_TODAY".equals(ask.action)) {
            trace.put("action", ask.action);
            return lateToday();
        }
        return "I can look this up in DEE-Go. You asked: " + text;
    }

    // A model may choose SHIPMENT_STATUS, LATE_TODAY, or NONE when a key is set.
    // No key, a failed call, or an unusable choice keeps the wording match.
    // GUIDE and PREPARE return before this and do not call the model.
    private Understood understand(String text) {
        try {
            ChatModel.Choice choice = chatModel.choose(text);
            Understood fromModel = fromChoice(text, choice);
            if (fromModel != null) {
                return fromModel;
            }
        } catch (RuntimeException ex) {
            // Fall through to the wording match.
        }
        return fromWords(text);
    }

    private Understood fromChoice(String text, ChatModel.Choice choice) {
        if (choice == null) {
            return null;
        }
        if ("LATE_TODAY".equals(choice.getAction())) {
            return Understood.lateToday("model");
        }
        if ("NONE".equals(choice.getAction())) {
            return Understood.none("model");
        }
        if ("SHIPMENT_STATUS".equals(choice.getAction())) {
            String trackingNo = choice.getTrackingNo();
            if (trackingNo != null
                    && text.contains(trackingNo)
                    && TRACKING_NO.matcher(trackingNo).matches()) {
                return Understood.shipmentStatus(trackingNo, "model");
            }
        }
        return null;
    }

    private Understood fromWords(String text) {
        Matcher matcher = TRACKING_NO.matcher(text);
        if (matcher.find()) {
            return Understood.shipmentStatus(matcher.group(), "words");
        }
        if (text.toLowerCase(Locale.ROOT).contains("late today")) {
            return Understood.lateToday("words");
        }
        return Understood.none("words");
    }

    private String shipmentStatus(String trackingNo) {
        try {
            Map<String, Object> body = http.get()
                    .uri(shipmentUrl + "/shipments/" + trackingNo)
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {
                    });
            if (body == null || body.get("status") == null) {
                return "Shipments did not answer.";
            }
            return "Parcel " + trackingNo + " is " + body.get("status") + ".";
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) {
                return "Parcel " + trackingNo + " was not found.";
            }
            return "Shipments did not answer.";
        } catch (Exception ex) {
            return "Shipments did not answer.";
        }
    }

    private String lateToday() {
        Integer fromParcels = parcelLateCount();
        if (fromParcels != null && fromParcels > 0) {
            return lateSentence(fromParcels);
        }
        try {
            Map<String, Object> body = http.get()
                    .uri(analyticsUrl + "/analytics/days/" + LocalDate.now())
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {
                    });
            Object delivery = body == null ? null : body.get("delivery");
            Object late = delivery instanceof Map<?, ?> counts ? counts.get("late") : null;
            if (!(late instanceof Number countValue)) {
                return "Analytics did not answer.";
            }
            return lateSentence(countValue.intValue());
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) {
                return "No report is stored for today.";
            }
            return "Analytics did not answer.";
        } catch (Exception ex) {
            return "Analytics did not answer.";
        }
    }

    private Integer parcelLateCount() {
        try {
            Map<String, Object> body = http.get()
                    .uri(shipmentUrl + "/shipments/summary?day=" + LocalDate.now())
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {
                    });
            Object late = body == null ? null : body.get("late");
            return late instanceof Number count ? count.intValue() : null;
        } catch (Exception ex) {
            return null;
        }
    }

    private String lateSentence(int count) {
        if (count == 0) {
            return "No deliveries are late today.";
        }
        if (count == 1) {
            return "1 delivery is late today.";
        }
        return count + " deliveries are late today.";
    }

    private String mode(String raw) {
        if (raw == null || raw.isBlank()) {
            return "ANSWER";
        }
        String mode = raw.trim().toUpperCase();
        if (!MODES.contains(mode)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mode must be ANSWER, GUIDE, or PREPARE");
        }
        return mode;
    }

    private String text(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A message is required");
        }
        return raw.trim();
    }

    private String currentMode(Long sessionId) {
        List<ChatMessage> rows = messageMapper.selectList(
                new LambdaQueryWrapper<ChatMessage>()
                        .eq(ChatMessage::getSessionId, sessionId)
                        .eq(ChatMessage::getRole, "ASSISTANT")
                        .orderByDesc(ChatMessage::getId)
                        .last("LIMIT 1"));
        if (rows.isEmpty() || rows.get(0).getToolTraceJson() == null) {
            return "ANSWER";
        }
        try {
            Map<String, Object> trace = objectMapper.readValue(
                    rows.get(0).getToolTraceJson(), new TypeReference<Map<String, Object>>() {
                    });
            Object mode = trace.get("mode");
            return mode == null ? "ANSWER" : mode.toString();
        } catch (Exception ex) {
            return "ANSWER";
        }
    }

    private ChatSession require(Long id) {
        ChatSession session = sessionMapper.selectById(id);
        if (session == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Unknown chat");
        }
        return session;
    }

    private ChatResponse toResponse(ChatSession session) {
        List<ChatMessage> rows = messageMapper.selectList(
                new LambdaQueryWrapper<ChatMessage>()
                        .eq(ChatMessage::getSessionId, session.getId())
                        .orderByAsc(ChatMessage::getId));
        List<ChatMessageResponse> messages = new ArrayList<>();
        for (ChatMessage row : rows) {
            ChatMessageResponse message = new ChatMessageResponse();
            message.setId(row.getId());
            message.setRole(row.getRole());
            message.setContent(row.getContent());
            message.setCreatedAt(row.getCreatedAt());
            messages.add(message);
        }
        ChatResponse response = new ChatResponse();
        response.setId(session.getId());
        response.setUserId(session.getUserId());
        response.setOrganizationId(session.getOrgId());
        response.setMode(currentMode(session.getId()));
        response.setMessages(messages);
        return response;
    }

    private String writeJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Chat could not be stored");
        }
    }

    private static final class Understood {

        private final String action;
        private final String trackingNo;
        private final String source;

        private Understood(String action, String trackingNo, String source) {
            this.action = action;
            this.trackingNo = trackingNo;
            this.source = source;
        }

        private static Understood none(String source) {
            return new Understood("NONE", null, source);
        }

        private static Understood shipmentStatus(String trackingNo, String source) {
            return new Understood("SHIPMENT_STATUS", trackingNo, source);
        }

        private static Understood lateToday(String source) {
            return new Understood("LATE_TODAY", null, source);
        }
    }
}