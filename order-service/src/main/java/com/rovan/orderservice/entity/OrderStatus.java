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
    CANCELLED;

    private static final Map<OrderStatus, Set<OrderStatus>> ALLOWED_TRANSITIONS = Map.of(
            PENDING, Set.of(PAYMENT_PENDING, CANCELLED),
            PAYMENT_PENDING, Set.of(CONFIRMED, PAYMENT_FAILED, CANCELLED),
            PAYMENT_FAILED, Set.of(),
            CONFIRMED, Set.of(PROCESSING),
            PROCESSING, Set.of(SHIPPED),
            SHIPPED, Set.of(DELIVERED),
            DELIVERED, Set.of(),
            CANCELLED, Set.of()
    );

    public boolean canTransitionTo(OrderStatus target) {
        return ALLOWED_TRANSITIONS.getOrDefault(this, Set.of()).contains(target);
    }
}
