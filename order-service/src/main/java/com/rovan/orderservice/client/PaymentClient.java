package com.rovan.orderservice.client;

import com.rovan.orderservice.exception.OrderException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

import java.util.Map;
import java.util.UUID;

// Service-to-service client for payment-service internal endpoints
// (/internal/payments/**, guarded by X-Internal-Token). Used by the
// admin-approved cancellation flow: tell paid orders apart from COD and
// refund the successful payment before an order is cancelled.
@Component
public class PaymentClient {

    private static final Logger log = LoggerFactory.getLogger(PaymentClient.class);

    private final RestTemplate loadBalancedRestTemplate;
    private final String internalServiceToken;

    public PaymentClient(@Qualifier("loadBalancedRestTemplate") RestTemplate restTemplate,
                         @Value("${internal.service.token}") String internalServiceToken) {
        this.loadBalancedRestTemplate = restTemplate;
        this.internalServiceToken = internalServiceToken;
    }

    // True when the order has a SUCCESS payment (paid online). 404 means
    // no successful payment — COD orders keep their cash payment PENDING,
    // so they correctly report false. Transport/server errors fail
    // CLOSED: guessing "unpaid" could cancel a paid order without a
    // refund, which is worse than a temporary 503.
    public boolean hasSuccessfulPayment(UUID orderId) {
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.set("X-Internal-Token", internalServiceToken);
            loadBalancedRestTemplate.exchange(
                    "http://PAYMENT-SERVICE/internal/payments/by-order/" + orderId,
                    org.springframework.http.HttpMethod.GET,
                    new HttpEntity<>(headers),
                    String.class);
            return true;
        } catch (HttpClientErrorException.NotFound e) {
            return false;
        } catch (Exception e) {
            log.error("Payment lookup failed for order {}: {}", orderId, e.getMessage());
            throw new OrderException(503, "Payment service unavailable");
        }
    }

    // Fully refunds the order's successful payment. refunded=false means
    // there was nothing to refund (COD/unpaid). Throws OrderException(502)
    // on provider failure so callers abort the cancellation — the admin
    // can retry once payments recover.
    public RefundResult refundByOrder(UUID orderId) {
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("X-Internal-Token", internalServiceToken);
            ResponseEntity<Map> res = loadBalancedRestTemplate.postForEntity(
                    "http://PAYMENT-SERVICE/internal/payments/refund-by-order/" + orderId,
                    new HttpEntity<>(Map.of(), headers),
                    Map.class);
            Map<?, ?> body = res.getBody();
            boolean refunded = body != null && Boolean.TRUE.equals(body.get("refunded"));
            Object amount = body != null ? body.get("refundAmount") : null;
            return new RefundResult(refunded, amount != null ? amount.toString() : null);
        } catch (Exception e) {
            log.error("Refund-by-order failed for order {}: {}", orderId, e.getMessage());
            throw new OrderException(502, "Payment refund failed — please retry");
        }
    }

    public record RefundResult(boolean refunded, String refundAmount) {
    }
}
