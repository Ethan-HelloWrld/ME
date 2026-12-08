package com.deego.notification.controller;

import com.deego.notification.dto.QueueWebhookRequest;
import com.deego.notification.dto.RegisterWebhookRequest;
import com.deego.notification.dto.WebhookDeliveryResponse;
import com.deego.notification.dto.WebhookResponse;
import com.deego.notification.service.WebhookService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/webhooks")
public class WebhookController {

    private final WebhookService webhookService;

    public WebhookController(WebhookService webhookService) {
        this.webhookService = webhookService;
    }

    @PostMapping
    public WebhookResponse register(@Valid @RequestBody RegisterWebhookRequest request) {
        return webhookService.register(request);
    }

    @GetMapping
    public List<WebhookResponse> list(@RequestParam Long organizationId) {
        return webhookService.list(organizationId);
    }

    @PostMapping("/{id}/events")
    public WebhookDeliveryResponse queue(@PathVariable Long id, @Valid @RequestBody QueueWebhookRequest request) {
        return webhookService.queue(id, request);
    }

    @PostMapping("/deliveries/{id}/retry")
    public WebhookDeliveryResponse retry(@PathVariable Long id) {
        return webhookService.retry(id);
    }
}
