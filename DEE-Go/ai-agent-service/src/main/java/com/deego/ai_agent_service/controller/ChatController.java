package com.deego.ai_agent_service.controller;

import com.deego.ai_agent_service.dto.ChatResponse;
import com.deego.ai_agent_service.dto.ChatTurnRequest;
import com.deego.ai_agent_service.dto.StartChatRequest;
import com.deego.ai_agent_service.service.ChatService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/chats")
public class ChatController {

    private final ChatService chatService;

    public ChatController(ChatService chatService) {
        this.chatService = chatService;
    }

    @PostMapping
    public ChatResponse start(@Valid @RequestBody StartChatRequest request) {
        return chatService.start(request);
    }

    @GetMapping("/{id}")
    public ChatResponse chat(@PathVariable Long id) {
        return chatService.chat(id);
    }

    @PostMapping("/{id}/messages")
    public ChatResponse say(@PathVariable Long id, @Valid @RequestBody ChatTurnRequest request) {
        return chatService.say(id, request);
    }
}