package com.rovan.orderservice.client;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.util.Map;
import java.util.UUID;

// Service-to-service client for notification-service POST /api/notifications/send.
// Fire-and-forget by design: a notification outage must never break or roll
// back an order transition, so every failure is logged and swallowed.
@Component
public class NotificationClient {

    private static final Logger log = LoggerFactory.getLogger(NotificationClient.class);

    private final RestTemplate loadBalancedRestTemplate;
    private final String internalServiceToken;

    public NotificationClient(@Qualifier("loadBalancedRestTemplate") RestTemplate restTemplate,
                              @Value("${internal.service.token}") String internalServiceToken) {
        this.loadBalancedRestTemplate = restTemplate;
        this.internalServiceToken = internalServiceToken;
    }

    public void notify(String userEmail, String notificationType, UUID orderId,
                       Map<String, Object> context) {
        notify(userEmail, notificationType, orderId, context, "EMAIL");
    }

    // channel: EMAIL delivers via the email provider; IN_APP persists the
    // row only (the notification bell reads it) — used for routine status
    // updates that shouldn't spam the customer's inbox.
    public void notify(String userEmail, String notificationType, UUID orderId,
                       Map<String, Object> context, String channel) {
        try {
            Map<String, Object> body = Map.of(
                    "user_email", userEmail,
                    "notification_type", notificationType,
                    "channel", channel,
                    "order_id", orderId.toString(),
                    "context", context == null ? Map.of() : context
            );
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("X-Internal-Token", internalServiceToken);
            loadBalancedRestTemplate.postForEntity(
                    "http://NOTIFICATION-SERVICE/api/notifications/send",
                    new HttpEntity<>(body, headers),
                    String.class
            );
        } catch (Exception e) {
            log.warn("Notification {} send failed for order {}: {}",
                    notificationType, orderId, e.getMessage());
        }
    }
}
