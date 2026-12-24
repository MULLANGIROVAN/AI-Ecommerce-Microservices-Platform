package com.rovan.orderservice;

import com.rovan.orderservice.entity.OrderStatus;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class OrderStatusTest {

    @Test
    void pendingCanGoToPaymentPendingOrCancelled() {
        assertTrue(OrderStatus.PENDING.canTransitionTo(OrderStatus.PAYMENT_PENDING));
        assertTrue(OrderStatus.PENDING.canTransitionTo(OrderStatus.CANCELLED));
        assertFalse(OrderStatus.PENDING.canTransitionTo(OrderStatus.CONFIRMED));
        assertFalse(OrderStatus.PENDING.canTransitionTo(OrderStatus.SHIPPED));
    }

    @Test
    void paymentPendingCanConfirmFailOrCancel() {
        assertTrue(OrderStatus.PAYMENT_PENDING.canTransitionTo(OrderStatus.CONFIRMED));
        assertTrue(OrderStatus.PAYMENT_PENDING.canTransitionTo(OrderStatus.PAYMENT_FAILED));
        assertTrue(OrderStatus.PAYMENT_PENDING.canTransitionTo(OrderStatus.CANCELLED));
    }

    @Test
    void happyPathTransitionsAreAllowed() {
        assertTrue(OrderStatus.CONFIRMED.canTransitionTo(OrderStatus.PROCESSING));
        assertTrue(OrderStatus.PROCESSING.canTransitionTo(OrderStatus.SHIPPED));
        assertTrue(OrderStatus.SHIPPED.canTransitionTo(OrderStatus.DELIVERED));
    }

    @Test
    void confirmedCanBeCancelledButNotSkippedAhead() {
        // COD orders are CONFIRMED at checkout with payment still pending —
        // the customer may cancel until the order starts processing.
        assertTrue(OrderStatus.CONFIRMED.canTransitionTo(OrderStatus.CANCELLED));
        assertTrue(OrderStatus.CONFIRMED.canTransitionTo(OrderStatus.PROCESSING));
        assertFalse(OrderStatus.CONFIRMED.canTransitionTo(OrderStatus.SHIPPED));
        assertFalse(OrderStatus.CONFIRMED.canTransitionTo(OrderStatus.DELIVERED));
    }

    @Test
    void paymentFailedCanRetryPaymentOrCancel() {
        assertTrue(OrderStatus.PAYMENT_FAILED.canTransitionTo(OrderStatus.PAYMENT_PENDING));
        assertTrue(OrderStatus.PAYMENT_FAILED.canTransitionTo(OrderStatus.CANCELLED));
        assertFalse(OrderStatus.PAYMENT_FAILED.canTransitionTo(OrderStatus.CONFIRMED));
        assertFalse(OrderStatus.PAYMENT_FAILED.canTransitionTo(OrderStatus.PENDING));
    }

    @Test
    void terminalStatesAllowNoTransitions() {
        assertFalse(OrderStatus.DELIVERED.canTransitionTo(OrderStatus.CANCELLED));
        assertFalse(OrderStatus.CANCELLED.canTransitionTo(OrderStatus.PENDING));
        assertFalse(OrderStatus.PAYMENT_FAILED.canTransitionTo(OrderStatus.CONFIRMED));
        assertFalse(OrderStatus.PAYMENT_FAILED.canTransitionTo(OrderStatus.DELIVERED));
    }

    @Test
    void cannotSkipStates() {
        assertFalse(OrderStatus.PENDING.canTransitionTo(OrderStatus.DELIVERED));
        assertFalse(OrderStatus.CONFIRMED.canTransitionTo(OrderStatus.SHIPPED));
        assertFalse(OrderStatus.PROCESSING.canTransitionTo(OrderStatus.CANCELLED));
    }
}
