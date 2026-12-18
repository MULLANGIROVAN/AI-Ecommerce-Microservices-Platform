package com.rovan.orderservice.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import com.rovan.orderservice.client.ProductClient;
import com.rovan.orderservice.entity.Order;
import com.rovan.orderservice.entity.OrderStatus;
import com.rovan.orderservice.exception.OrderException;
import com.rovan.orderservice.repository.OrderRepository;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class OrderPaymentOutcomeTest {

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private ProductClient productClient;

    @Mock
    private StockReleaseTracker stockReleaseTracker;

    @InjectMocks
    private OrderService orderService;

    private Order order;

    @BeforeEach
    void setUp() {
        order = new Order();
        org.springframework.test.util.ReflectionTestUtils.setField(order, "id", UUID.randomUUID());
        order.setUserEmail("demo@example.com");
        order.setStatus(OrderStatus.PENDING);
        order.setTotalAmount(new java.math.BigDecimal("100.00"));

        when(orderRepository.findById(order.getId())).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void successFromPendingConfirmsOrder() {
        orderService.applyPaymentOutcome(order.getId(), "SUCCESS");
        assertEquals(OrderStatus.CONFIRMED, order.getStatus());
    }

    @Test
    void successFromPaymentPendingConfirmsOrder() {
        order.setStatus(OrderStatus.PAYMENT_PENDING);
        orderService.applyPaymentOutcome(order.getId(), "SUCCESS");
        assertEquals(OrderStatus.CONFIRMED, order.getStatus());
    }

    @Test
    void successFromPaymentFailedRetriesThroughPaymentPending() {
        order.setStatus(OrderStatus.PAYMENT_FAILED);
        orderService.applyPaymentOutcome(order.getId(), "SUCCESS");
        assertEquals(OrderStatus.CONFIRMED, order.getStatus());
    }

    @Test
    void failedFromPendingMarksPaymentFailed() {
        orderService.applyPaymentOutcome(order.getId(), "FAILED");
        assertEquals(OrderStatus.PAYMENT_FAILED, order.getStatus());
    }

    @Test
    void failedFromPaymentPendingMarksPaymentFailed() {
        order.setStatus(OrderStatus.PAYMENT_PENDING);
        orderService.applyPaymentOutcome(order.getId(), "FAILED");
        assertEquals(OrderStatus.PAYMENT_FAILED, order.getStatus());
    }

    @Test
    void replayedSuccessIsIdempotent() {
        order.setStatus(OrderStatus.CONFIRMED);
        orderService.applyPaymentOutcome(order.getId(), "SUCCESS");
        assertEquals(OrderStatus.CONFIRMED, order.getStatus());
        verify(orderRepository, never()).save(any());
    }

    @Test
    void failedAfterConfirmedIsRejected() {
        order.setStatus(OrderStatus.CONFIRMED);
        assertThrows(OrderException.class,
                () -> orderService.applyPaymentOutcome(order.getId(), "FAILED"));
        assertEquals(OrderStatus.CONFIRMED, order.getStatus());
    }

    @Test
    void outcomeOnCancelledOrderIsRejected() {
        order.setStatus(OrderStatus.CANCELLED);
        assertThrows(OrderException.class,
                () -> orderService.applyPaymentOutcome(order.getId(), "SUCCESS"));
        assertEquals(OrderStatus.CANCELLED, order.getStatus());
    }

    @Test
    void invalidOutcomeIsRejected() {
        assertThrows(OrderException.class,
                () -> orderService.applyPaymentOutcome(order.getId(), "REFUNDED"));
    }
}
