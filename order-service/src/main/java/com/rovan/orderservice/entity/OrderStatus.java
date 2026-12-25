package com.rovan.orderservice.entity;

import java.util.Map;
import java.util.Set;

public enum OrderStatus {
    PENDING,
    PAYMENT_PENDING,
    PAYMENT_FAILED,
    CONFIRMED,
    PROCESSING,
    SHIPPED,
    DELIVERED,
    // Customer asked to cancel a paid order — waits for admin approval.
    // Resolution (approve->CANCELLED+refund, reject->back to the stored
    // previous status) happens only via the dedicated endpoints.
    CANCEL_REQUESTED,
    CANCELLED;

    private static final Map<OrderStatus, Set<OrderStatus>> ALLOWED_TRANSITIONS = Map.of(
            PENDING, Set.of(PAYMENT_PENDING, CANCELLED),
            PAYMENT_PENDING, Set.of(CONFIRMED, PAYMENT_FAILED, CANCELLED),
            // PAYMENT_FAILED is not terminal: the customer may retry the
            // payment (back to PAYMENT_PENDING) or abandon the order
            // (CANCELLED releases the reserved stock).
            PAYMENT_FAILED, Set.of(PAYMENT_PENDING, CANCELLED),
            // CONFIRMED can still be cancelled — covers Cash-on-Delivery
            // orders (confirmed at checkout, unpaid until delivery). The
            // customer-facing UI restricts the button to COD orders;
            // once an order is PROCESSING+ it can no longer be cancelled.
            CONFIRMED, Set.of(PROCESSING, CANCELLED, CANCEL_REQUESTED),
            PROCESSING, Set.of(SHIPPED, CANCEL_REQUESTED),
            SHIPPED, Set.of(DELIVERED),
            DELIVERED, Set.of(),
            CANCEL_REQUESTED, Set.of(CONFIRMED, PROCESSING, CANCELLED),
            CANCELLED, Set.of()
    );

    public boolean canTransitionTo(OrderStatus target) {
        return ALLOWED_TRANSITIONS.getOrDefault(this, Set.of()).contains(target);
    }
}
