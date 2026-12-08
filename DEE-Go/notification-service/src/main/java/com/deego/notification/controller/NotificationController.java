package com.deego.notification.controller;

import com.deego.notification.dto.CreateNotificationRequest;
import com.deego.notification.dto.NotificationResponse;
import com.deego.notification.service.NotificationService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(NotificationService notificationService) {
        this.notificationService = notificationService;
    }

    @PostMapping
    public NotificationResponse record(@Valid @RequestBody CreateNotificationRequest request) {
        return notificationService.record(request);
    }

    @GetMapping
    public List<NotificationResponse> list(@RequestParam String target) {
        return notificationService.list(target);
    }
}
