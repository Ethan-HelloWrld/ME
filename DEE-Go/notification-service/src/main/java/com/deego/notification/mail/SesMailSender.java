package com.deego.notification.mail;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import software.amazon.awssdk.http.urlconnection.UrlConnectionHttpClient;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.sesv2.SesV2Client;
import software.amazon.awssdk.services.sesv2.model.Body;
import software.amazon.awssdk.services.sesv2.model.Content;
import software.amazon.awssdk.services.sesv2.model.Destination;
import software.amazon.awssdk.services.sesv2.model.EmailContent;
import software.amazon.awssdk.services.sesv2.model.Message;
import software.amazon.awssdk.services.sesv2.model.SendEmailRequest;

@Component
public class SesMailSender {

    private final String from;
    private final String region;
    private volatile SesV2Client client;

    public SesMailSender(
            @Value("${deego.mail.from:}") String from,
            @Value("${deego.mail.region:us-east-1}") String region) {
        this.from = from == null ? "" : from.trim();
        this.region = region == null || region.isBlank() ? "us-east-1" : region.trim();
    }

    public void send(String to, String subject, String text) {
        if (from.isEmpty()) {
            throw new IllegalStateException("DEEGO_MAIL_FROM is not set");
        }
        client().sendEmail(SendEmailRequest.builder()
                .fromEmailAddress(from)
                .destination(Destination.builder().toAddresses(to).build())
                .content(EmailContent.builder()
                        .simple(Message.builder()
                                .subject(Content.builder().data(subject).build())
                                .body(Body.builder()
                                        .text(Content.builder().data(text).build())
                                        .build())
                                .build())
                        .build())
                .build());
    }

    private SesV2Client client() {
        SesV2Client existing = client;
        if (existing != null) {
            return existing;
        }
        synchronized (this) {
            if (client == null) {
                client = SesV2Client.builder()
                        .region(Region.of(region))
                        .httpClient(UrlConnectionHttpClient.create())
                        .build();
            }
            return client;
        }
    }
}
