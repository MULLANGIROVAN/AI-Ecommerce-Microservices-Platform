package com.rovan.orderservice.client;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

// Looks up the customer's display name from user-service for
// notification personalization. Returns null on any failure — a missing
// name must never block an order transition.
@Component
public class UserClient {

    private static final Logger log = LoggerFactory.getLogger(UserClient.class);

    private final RestTemplate loadBalancedRestTemplate;
    private final String internalServiceToken;

    public UserClient(@Qualifier("loadBalancedRestTemplate") RestTemplate restTemplate,
                      @Value("${internal.service.token}") String internalServiceToken) {
        this.loadBalancedRestTemplate = restTemplate;
        this.internalServiceToken = internalServiceToken;
    }

    public String getDisplayName(String email) {
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.set("X-Internal-Token", internalServiceToken);
            ResponseEntity<Map<String, Object>> response = loadBalancedRestTemplate.exchange(
                    "http://USER-SERVICE/internal/users/by-email?email={email}",
                    HttpMethod.GET,
                    new HttpEntity<>(headers),
                    new ParameterizedTypeReference<>() {}
            );
            Map<String, Object> body = response.getBody();
            if (body == null) {
                return null;
            }
            Object name = body.get("fullName");
            return name instanceof String s && !s.isBlank() ? s.trim() : null;
        } catch (Exception e) {
            log.warn("Profile lookup failed for {}: {}", email, e.getMessage());
            return null;
        }
    }
}
