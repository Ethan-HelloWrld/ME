package com.deego.ai_agent_service.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * Asks an OpenAI-compatible chat completion to choose one action.
 * An empty key, a missing address or model name, or a failed call returns nothing
 * so the caller can keep matching the wording itself.
 */
@Component
public class ChatModel {

    private static final Logger log = LoggerFactory.getLogger(ChatModel.class);
    private static final Set<String> ACTIONS = Set.of(
            "SHIPMENT_STATUS", "LATE_TODAY", "MOST_STOPS_LEFT", "CANCEL", "RELEASE", "CONFIRM", "DECLINE", "DONE", "NONE");
    private static final String INSTRUCTIONS = ""
            + "Reply with one JSON object and no other text. "
            + "Use {\"action\":\"SHIPMENT_STATUS\",\"trackingNo\":\"...\"} when the user asks about one parcel. "
            + "The number looks like DG, then 8 digits, a hyphen, and 4 digits. "
            + "Use the number in the message, or the parcel already mentioned when they say it or that parcel. "
            + "Use {\"action\":\"LATE_TODAY\"} when they ask how many deliveries are late today, "
            + "including other wording for that same question. "
            + "Use {\"action\":\"MOST_STOPS_LEFT\"} when they ask which courier has the most stops left, "
            + "including other wording for that same question. "
            + "Use {\"action\":\"CANCEL\",\"trackingNo\":\"...\"} when they want that parcel cancelled. "
            + "Use {\"action\":\"RELEASE\",\"trackingNo\":\"...\"} when they want that parcel released. "
            + "Use {\"action\":\"CONFIRM\"} only when a confirmation is waiting and they agree. "
            + "Use {\"action\":\"DECLINE\"} only when a confirmation is waiting and they refuse. "
            + "Use {\"action\":\"DONE\"} when they say the conversation is over, such as that's all. "
            + "Use {\"action\":\"NONE\"} for anything else. "
            + "Do not invent a tracking number. Do not answer in a sentence.";

    private final String baseUrl;
    private final String apiKey;
    private final String model;
    private final RestClient http;
    private final ObjectMapper objectMapper;

    public ChatModel(
            @Value("${deego.ai.base-url:}") String baseUrl,
            @Value("${deego.ai.api-key:}") String apiKey,
            @Value("${deego.ai.model:}") String model,
            ObjectMapper objectMapper) {
        this.baseUrl = trim(baseUrl);
        this.apiKey = trim(apiKey);
        this.model = trim(model);
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(3));
        factory.setReadTimeout(Duration.ofSeconds(8));
        this.http = RestClient.builder().requestFactory(factory).build();
        this.objectMapper = objectMapper;
    }

    public Choice choose(String text, String rememberedTrackingNo, String pending) {
        if (!enabled()) {
            return null;
        }
        try {
            String raw = http.post()
                    .uri(completionsUrl())
                    .header("Authorization", "Bearer " + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(requestBody(prompt(text, rememberedTrackingNo, pending)))
                    .retrieve()
                    .body(String.class);
            return parse(raw);
        } catch (RestClientResponseException ex) {
            log.warn("Chat model returned HTTP {}", ex.getStatusCode().value());
            return null;
        } catch (Exception ex) {
            log.warn("Chat model did not answer");
            return null;
        }
    }

    private boolean enabled() {
        return !apiKey.isEmpty()
                && !model.isEmpty()
                && (baseUrl.startsWith("http://") || baseUrl.startsWith("https://"));
    }

    private String completionsUrl() {
        String root = baseUrl.endsWith("/") ? baseUrl.substring(0, baseUrl.length() - 1) : baseUrl;
        return root + "/chat/completions";
    }

    private String prompt(String text, String rememberedTrackingNo, String pending) {
        StringBuilder prompt = new StringBuilder();
        if (rememberedTrackingNo != null && !rememberedTrackingNo.isBlank()) {
            prompt.append("Parcel already mentioned: ").append(rememberedTrackingNo).append('\n');
        }
        if ("CANCEL".equals(pending) || "RELEASE".equals(pending)) {
            prompt.append("Waiting to confirm: ").append(pending).append('\n');
        }
        prompt.append(text);
        return prompt.toString();
    }

    private Map<String, Object> requestBody(String text) {
        Map<String, String> system = new LinkedHashMap<>();
        system.put("role", "system");
        system.put("content", INSTRUCTIONS);
        Map<String, String> user = new LinkedHashMap<>();
        user.put("role", "user");
        user.put("content", text);
        List<Map<String, String>> messages = new ArrayList<>();
        messages.add(system);
        messages.add(user);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("temperature", 0);
        body.put("max_tokens", 80);
        body.put("messages", messages);
        return body;
    }

    private Choice parse(String raw) throws Exception {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        JsonNode root = objectMapper.readTree(raw);
        JsonNode choices = root.path("choices");
        if (!choices.isArray() || choices.isEmpty()) {
            return null;
        }
        JsonNode content = choices.get(0).path("message").path("content");
        if (!content.isTextual()) {
            return null;
        }
        String json = jsonObject(content.asText());
        JsonNode choice = objectMapper.readTree(json);
        String action = choice.path("action").asText("").trim().toUpperCase(Locale.ROOT);
        if (!ACTIONS.contains(action)) {
            return null;
        }
        String trackingNo = choice.path("trackingNo").isTextual()
                ? choice.path("trackingNo").asText().trim()
                : null;
        if (trackingNo != null && trackingNo.isEmpty()) {
            trackingNo = null;
        }
        return new Choice(action, trackingNo);
    }

    private String jsonObject(String content) {
        String trimmed = content.trim();
        if (trimmed.startsWith("```")) {
            int start = trimmed.indexOf('\n');
            int end = trimmed.lastIndexOf("```");
            if (start >= 0 && end > start) {
                trimmed = trimmed.substring(start + 1, end).trim();
            }
        }
        int open = trimmed.indexOf('{');
        int close = trimmed.lastIndexOf('}');
        if (open >= 0 && close > open) {
            return trimmed.substring(open, close + 1);
        }
        return trimmed;
    }

    private static String trim(String value) {
        return value == null ? "" : value.trim();
    }

    public static final class Choice {

        private final String action;
        private final String trackingNo;

        public Choice(String action, String trackingNo) {
            this.action = action;
            this.trackingNo = trackingNo;
        }

        public String getAction() {
            return action;
        }

        public String getTrackingNo() {
            return trackingNo;
        }
    }
}
