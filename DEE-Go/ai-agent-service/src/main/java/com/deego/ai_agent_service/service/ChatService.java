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
    private static final Pattern IT = Pattern.compile("\\bit\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern CANCEL_WORD = Pattern.compile("\\bcancel\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern RELEASE_WORD = Pattern.compile("\\brelease\\b", Pattern.CASE_INSENSITIVE);

    private final ChatSessionMapper sessionMapper;
    private final ChatMessageMapper messageMapper;
    private final ObjectMapper objectMapper;
    private final RestClient http;
    private final ChatModel chatModel;
    private final String shipmentUrl;
    private final String analyticsUrl;
    private final String routingUrl;

    public ChatService(ChatSessionMapper sessionMapper,
            ChatMessageMapper messageMapper,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder,
            ChatModel chatModel,
            @Value("${shipment.service-url:http://localhost:8082}") String shipmentUrl,
            @Value("${analytics.service-url:http://localhost:8089}") String analyticsUrl,
            @Value("${routing.service-url:http://localhost:8086}") String routingUrl) {
        this.sessionMapper = sessionMapper;
        this.messageMapper = messageMapper;
        this.objectMapper = objectMapper;
        this.http = restClientBuilder.build();
        this.chatModel = chatModel;
        this.shipmentUrl = shipmentUrl;
        this.analyticsUrl = analyticsUrl;
        this.routingUrl = routingUrl;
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
        String answer = reply(sessionId, mode, text, trace);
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

    private String reply(Long sessionId, String mode, String text, Map<String, Object> trace) {
        trace.put("mode", mode);
        if ("GUIDE".equals(mode)) {
            return "Do this yourself in the console. You asked: " + text;
        }
        if ("PREPARE".equals(mode)) {
            return "Here is a draft. Confirm it before anything is submitted. You asked: " + text;
        }
        ThreadState state = threadState(sessionId);
        if (state.closed) {
            trace.put("action", "FINISHED");
            trace.put("closed", true);
            return "This conversation is finished.";
        }
        Understood ask = understand(text, state);
        trace.put("source", ask.source);
        trace.put("action", ask.action);
        if (ask.trackingNo != null) {
            trace.put("trackingNo", ask.trackingNo);
        }
        if ("SHIPMENT_STATUS".equals(ask.action)) {
            return shipmentStatus(ask.trackingNo);
        }
        if ("LATE_TODAY".equals(ask.action)) {
            return lateToday();
        }
        if ("MOST_STOPS_LEFT".equals(ask.action)) {
            return mostStopsLeft();
        }
        if ("CANCEL".equals(ask.action)) {
            trace.put("pending", "CANCEL");
            return "Cancel parcel " + ask.trackingNo + "? Confirm before it is cancelled.";
        }
        if ("RELEASE".equals(ask.action)) {
            trace.put("pending", "RELEASE");
            return "Release parcel " + ask.trackingNo + "? Confirm before the hold is cleared.";
        }
        if ("NEED_TRACKING".equals(ask.action)) {
            return "Tell me the tracking number first.";
        }
        if ("CONFIRM".equals(ask.action)) {
            return confirm(state, trace);
        }
        if ("DECLINE".equals(ask.action)) {
            return "Nothing was changed.";
        }
        if ("DONE".equals(ask.action)) {
            trace.put("closed", true);
            return "All set.";
        }
        return "I can look this up in DEE-Go. You asked: " + text;
    }

    // A model may choose an action when a key is set. It does not write the reply.
    // No key, a failed call, or an unusable choice keeps the wording match.
    // GUIDE and PREPARE return before this and do not call the model.
    // A finished conversation does not call the model either.
    private Understood understand(String text, ThreadState state) {
        try {
            ChatModel.Choice choice = chatModel.choose(text, state.trackingNo, state.pending);
            Understood fromModel = fromChoice(text, state, choice);
            if (fromModel != null) {
                return fromModel;
            }
        } catch (RuntimeException ex) {
            // Fall through to the wording match.
        }
        return fromWords(text, state);
    }

    private Understood fromChoice(String text, ThreadState state, ChatModel.Choice choice) {
        if (choice == null) {
            return null;
        }
        String action = choice.getAction();
        if ("LATE_TODAY".equals(action)) {
            return Understood.lateToday("model");
        }
        if ("MOST_STOPS_LEFT".equals(action)) {
            return Understood.mostStopsLeft("model");
        }
        if ("NONE".equals(action)) {
            return Understood.none("model");
        }
        if ("DONE".equals(action)) {
            return Understood.done("model");
        }
        if ("CONFIRM".equals(action)) {
            if (state.pending != null && state.trackingNo != null) {
                return Understood.confirm(state.trackingNo, "model");
            }
            return null;
        }
        if ("DECLINE".equals(action)) {
            if (state.pending != null) {
                return Understood.decline("model");
            }
            return null;
        }
        if ("SHIPMENT_STATUS".equals(action)) {
            String trackingNo = knownNumber(text, state, choice.getTrackingNo());
            if (trackingNo != null) {
                return Understood.shipmentStatus(trackingNo, "model");
            }
            return null;
        }
        if ("CANCEL".equals(action) || "RELEASE".equals(action)) {
            String trackingNo = knownNumber(text, state, choice.getTrackingNo());
            if (trackingNo == null) {
                return null;
            }
            if ("CANCEL".equals(action)) {
                return Understood.cancel(trackingNo, "model");
            }
            return Understood.release(trackingNo, "model");
        }
        return null;
    }

    private Understood fromWords(String text, ThreadState state) {
        String lower = text.toLowerCase(Locale.ROOT).replace('’', '\'');
        if (lower.contains("that's all") || lower.contains("thats all")) {
            return Understood.done("words");
        }
        boolean wantsCancel = CANCEL_WORD.matcher(text).find();
        boolean wantsRelease = RELEASE_WORD.matcher(text).find();
        if (wantsCancel && !wantsRelease) {
            return actOrAsk("CANCEL", text, state);
        }
        if (wantsRelease && !wantsCancel) {
            return actOrAsk("RELEASE", text, state);
        }
        if (state.pending != null && lower.matches("yes[.!]?")) {
            return Understood.confirm(state.trackingNo, "words");
        }
        if (state.pending != null && lower.matches("no[.!]?")) {
            return Understood.decline("words");
        }
        String inText = numberIn(text);
        if (inText != null) {
            return Understood.shipmentStatus(inText, "words");
        }
        if (refersToParcel(lower)) {
            if (state.trackingNo == null) {
                return Understood.needTracking("words");
            }
            return Understood.shipmentStatus(state.trackingNo, "words");
        }
        if (lower.contains("late today")) {
            return Understood.lateToday("words");
        }
        if (lower.contains("stops left")) {
            return Understood.mostStopsLeft("words");
        }
        return Understood.none("words");
    }

    private Understood actOrAsk(String action, String text, ThreadState state) {
        String trackingNo = numberIn(text);
        if (trackingNo == null) {
            trackingNo = state.trackingNo;
        }
        if (trackingNo == null) {
            return Understood.needTracking("words");
        }
        if ("CANCEL".equals(action)) {
            return Understood.cancel(trackingNo, "words");
        }
        return Understood.release(trackingNo, "words");
    }

    private String knownNumber(String text, ThreadState state, String offered) {
        if (offered != null && TRACKING_NO.matcher(offered).matches()
                && (text.contains(offered) || offered.equals(state.trackingNo))) {
            return offered;
        }
        String inText = numberIn(text);
        if (inText != null) {
            return inText;
        }
        if (state.trackingNo != null && refersToParcel(text.toLowerCase(Locale.ROOT).replace('’', '\''))) {
            return state.trackingNo;
        }
        return null;
    }

    private String numberIn(String text) {
        Matcher matcher = TRACKING_NO.matcher(text);
        return matcher.find() ? matcher.group() : null;
    }

    private boolean refersToParcel(String lower) {
        return IT.matcher(lower).find() || lower.contains("that parcel") || lower.contains("the parcel");
    }

    private String confirm(ThreadState state, Map<String, Object> trace) {
        trace.put("trackingNo", state.trackingNo);
        if ("CANCEL".equals(state.pending)) {
            return changeParcel(state.trackingNo, "/cancel",
                    "Parcel " + state.trackingNo + " is CANCELLED.",
                    "Parcel " + state.trackingNo + " could not be cancelled.");
        }
        if ("RELEASE".equals(state.pending)) {
            return changeParcel(state.trackingNo, "/release",
                    "Parcel " + state.trackingNo + " is released.",
                    "Parcel " + state.trackingNo + " could not be released.");
        }
        return "Nothing was changed.";
    }

    private String changeParcel(String trackingNo, String path, String done, String failed) {
        try {
            http.post()
                    .uri(shipmentUrl + "/shipments/" + trackingNo + path)
                    .retrieve()
                    .toBodilessEntity();
            return done;
        } catch (RestClientResponseException ex) {
            int status = ex.getStatusCode().value();
            if (status == 409) {
                return "Parcel " + trackingNo + " is already closed.";
            }
            if (status == 404) {
                return "Parcel " + trackingNo + " was not found.";
            }
            return failed;
        } catch (Exception ex) {
            return failed;
        }
    }

    private ThreadState threadState(Long sessionId) {
        ThreadState state = new ThreadState();
        List<ChatMessage> rows = messageMapper.selectList(
                new LambdaQueryWrapper<ChatMessage>()
                        .eq(ChatMessage::getSessionId, sessionId)
                        .orderByAsc(ChatMessage::getId));
        Map<String, Object> lastAssistant = Map.of();
        for (ChatMessage row : rows) {
            if ("USER".equals(row.getRole()) && row.getContent() != null) {
                String found = numberIn(row.getContent());
                if (found != null) {
                    state.trackingNo = found;
                }
            }
            if (!"ASSISTANT".equals(row.getRole())) {
                continue;
            }
            Map<String, Object> trace = readTrace(row.getToolTraceJson());
            lastAssistant = trace;
            Object trackingNo = trace.get("trackingNo");
            if (trackingNo != null && !trackingNo.toString().isBlank()) {
                state.trackingNo = trackingNo.toString();
            }
            if (Boolean.TRUE.equals(trace.get("closed"))) {
                state.closed = true;
            }
        }
        Object pending = lastAssistant.get("pending");
        if ("CANCEL".equals(pending) || "RELEASE".equals(pending)) {
            state.pending = pending.toString();
        }
        return state;
    }

    private Map<String, Object> readTrace(String json) {
        if (json == null || json.isBlank()) {
            return Map.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<Map<String, Object>>() {
            });
        } catch (Exception ex) {
            return Map.of();
        }
    }

    private String mostStopsLeft() {
        try {
            Map<String, Object> body = http.get()
                    .uri(routingUrl + "/routes/pending?day=" + LocalDate.now())
                    .retrieve()
                    .body(new ParameterizedTypeReference<Map<String, Object>>() {
                    });
            Object pending = body == null ? null : body.get("pendingStops");
            if (!(pending instanceof Number countValue)) {
                return "Routes did not answer.";
            }
            int count = countValue.intValue();
            Object courier = body.get("courierId");
            if (!(courier instanceof Number courierId) || count <= 0) {
                return "No courier has stops left today.";
            }
            if (count == 1) {
                return "Courier " + courierId.longValue() + " has 1 stop left, the most today.";
            }
            return "Courier " + courierId.longValue() + " has " + count + " stops left, the most today.";
        } catch (Exception ex) {
            return "Routes did not answer.";
        }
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

        private static Understood mostStopsLeft(String source) {
            return new Understood("MOST_STOPS_LEFT", null, source);
        }

        private static Understood cancel(String trackingNo, String source) {
            return new Understood("CANCEL", trackingNo, source);
        }

        private static Understood release(String trackingNo, String source) {
            return new Understood("RELEASE", trackingNo, source);
        }

        private static Understood needTracking(String source) {
            return new Understood("NEED_TRACKING", null, source);
        }

        private static Understood confirm(String trackingNo, String source) {
            return new Understood("CONFIRM", trackingNo, source);
        }

        private static Understood decline(String source) {
            return new Understood("DECLINE", null, source);
        }

        private static Understood done(String source) {
            return new Understood("DONE", null, source);
        }
    }

    private static final class ThreadState {

        private String trackingNo;
        private String pending;
        private boolean closed;
    }
}