package com.rovan.orderservice.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.List;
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
import com.rovan.orderservice.entity.OrderItem;
import com.rovan.orderservice.entity.OrderStatus;
import com.rovan.orderservice.exception.OrderException;
import com.rovan.orderservice.repository.OrderRepository;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class OrderServiceStockReleaseTest {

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
        order.setStatus(OrderStatus.PAYMENT_FAILED);
        order.setTotalAmount(new java.math.BigDecimal("100.00"));

        OrderItem item = new OrderItem();
        item.setProductId(2L);
        item.setProductName("Keyboard");
        item.setUnitPrice(new java.math.BigDecimal("100.00"));
        item.setQuantity(2);
        item.setSubtotal(new java.math.BigDecimal("200.00"));
        order.addItem(item);

        when(orderRepository.findById(order.getId())).thenReturn(Optional.of(order));
        when(orderRepository.findWithLockById(order.getId())).thenReturn(Optional.of(order));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void cancelReleasesStockForPaymentFailedOrder() {
        orderService.cancelOrder(order.getId(), "demo@example.com", "USER", "jwt");

        verify(productClient).releaseStock(eq(2L), eq(2), eq("jwt"));
        assertEquals(OrderStatus.CANCELLED, order.getStatus());
    }

    @Test
    void adminCancelViaStatusUpdateAlsoReleasesStock() {
        orderService.updateStatus(order.getId(), OrderStatus.CANCELLED, "ADMIN", "admin-jwt");

        verify(productClient).releaseStock(eq(2L), eq(2), eq("admin-jwt"));
        assertEquals(OrderStatus.CANCELLED, order.getStatus());
    }

    @Test
    void paymentFailedCanReturnToPaymentPendingWithoutReleasingStock() {
        orderService.updateStatus(order.getId(), OrderStatus.PAYMENT_PENDING, "ADMIN", "admin-jwt");

        verify(productClient, never()).releaseStock(any(), anyInt(), any());
        assertEquals(OrderStatus.PAYMENT_PENDING, order.getStatus());
    }

    @Test
    void deliveredOrderCannotBeCancelled() {
        order.setStatus(OrderStatus.DELIVERED);

        assertThrows(OrderException.class,
                () -> orderService.cancelOrder(order.getId(), "demo@example.com", "USER", "jwt"));
        verify(productClient, never()).releaseStock(any(), anyInt(), any());
    }

    @Test
    void nonOwnerCannotCancel() {
        assertThrows(OrderException.class,
                () -> orderService.cancelOrder(order.getId(), "other@example.com", "USER", "jwt"));
        verify(productClient, never()).releaseStock(any(), anyInt(), any());
    }

    @Test
    void alreadyReleasedItemIsSkippedOnRetry() {
        OrderItem item = order.getItems().get(0);
        item.setStockReleased(true);

        orderService.cancelOrder(order.getId(), "demo@example.com", "USER", "jwt");

        verify(productClient, never()).releaseStock(any(), anyInt(), any());
        verify(stockReleaseTracker, never()).markReleased(any());
        assertEquals(OrderStatus.CANCELLED, order.getStatus());
    }

    @Test
    void failedReleaseUnmarksItemSoRetryCanSucceed() {
        doThrow(new RuntimeException("product-service down"))
                .when(productClient).releaseStock(any(), anyInt(), any());

        assertThrows(RuntimeException.class,
                () -> orderService.cancelOrder(order.getId(), "demo@example.com", "USER", "jwt"));

        verify(stockReleaseTracker).markReleased(any());
        verify(stockReleaseTracker).markUnreleased(any());
        // Status must NOT be cancelled — the order stays retryable.
        assertEquals(OrderStatus.PAYMENT_FAILED, order.getStatus());
    }
}
