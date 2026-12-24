package com.rovan.orderservice.service;

import com.rovan.orderservice.client.NotificationClient;
import com.rovan.orderservice.client.ProductClient;
import com.rovan.orderservice.client.ProductInfo;
import com.rovan.orderservice.dto.OrderItemRequest;
import com.rovan.orderservice.dto.OrderItemResponse;
import com.rovan.orderservice.dto.OrderRequest;
import com.rovan.orderservice.dto.OrderResponse;
import com.rovan.orderservice.entity.Order;
import com.rovan.orderservice.entity.OrderItem;
import com.rovan.orderservice.entity.OrderStatus;
import com.rovan.orderservice.exception.OrderException;
import com.rovan.orderservice.exception.ResourceNotFoundException;
import com.rovan.orderservice.repository.OrderRepository;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class OrderService {

    private static final Logger log = LoggerFactory.getLogger(OrderService.class);

    private final OrderRepository orderRepository;
    private final ProductClient productClient;
    private final StockReleaseTracker stockReleaseTracker;
    private final NotificationClient notificationClient;

    @PersistenceContext
    private EntityManager entityManager;

    public OrderService(OrderRepository orderRepository, ProductClient productClient,
                        StockReleaseTracker stockReleaseTracker,
                        NotificationClient notificationClient) {
        this.orderRepository = orderRepository;
        this.productClient = productClient;
        this.stockReleaseTracker = stockReleaseTracker;
        this.notificationClient = notificationClient;
    }

    @Transactional
    public OrderResponse createOrder(String userEmail, OrderRequest request, String authToken,
                                     String idempotencyKey) {
        // The key is mandatory: without it a retried/double-submitted request
        // would create a second order, reserve stock twice and allow a
        // duplicate payment.
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new OrderException(400, "Idempotency-Key header is required");
        }

        // Serialize concurrent requests that share an Idempotency-Key.
        // A Postgres transaction-scoped advisory lock makes the second
        // request wait for the first to commit, after which the
        // findByIdempotencyKey check below sees the winner's order.
        // (Catch-and-return inside the tx is impossible: Postgres aborts
        // the whole transaction on a constraint violation.)
        entityManager.createNativeQuery(
                "SELECT pg_advisory_xact_lock(hashtextextended(?, 0))")
                .setParameter(1, idempotencyKey)
                .getSingleResult();

        // Retry safety: same key returns the already-created order.
        var existing = orderRepository.findByIdempotencyKey(idempotencyKey);
        if (existing.isPresent()) {
            return mapToResponse(existing.get());
        }

        List<ReservedItem> reserved = new ArrayList<>();
        try {
            Order order = new Order();
            order.setUserEmail(userEmail);
            order.setStatus(OrderStatus.PENDING);
            order.setIdempotencyKey(idempotencyKey);

            BigDecimal total = BigDecimal.ZERO;

            for (OrderItemRequest itemRequest : request.getItems()) {
                ProductInfo product = productClient.getProduct(itemRequest.getProductId());

                if (product.getStockQuantity() == null
                        || product.getStockQuantity() < itemRequest.getQuantity()) {
                    throw new OrderException(409,
                            "Insufficient stock for product: " + product.getName());
                }

                // Reserve stock atomically in product-service. If this fails
                // (race condition), earlier reservations are compensated below.
                productClient.reserveStock(product.getId(), itemRequest.getQuantity(), authToken);
                reserved.add(new ReservedItem(product.getId(), itemRequest.getQuantity()));

                BigDecimal unitPrice = product.getPrice(); // trusted server-side price
                BigDecimal subtotal = unitPrice.multiply(BigDecimal.valueOf(itemRequest.getQuantity()));
                total = total.add(subtotal);

                OrderItem item = new OrderItem();
                item.setProductId(product.getId());
                item.setProductName(product.getName());
                item.setUnitPrice(unitPrice);
                item.setQuantity(itemRequest.getQuantity());
                item.setSubtotal(subtotal);
                order.addItem(item);
            }

            order.setTotalAmount(total);
            // saveAndFlush forces the INSERT now so a unique-constraint
            // violation (concurrent idempotency-key race) is catchable here
            // instead of escaping at transaction commit.
            Order saved = orderRepository.saveAndFlush(order);
            return mapToResponse(saved);
        } catch (RuntimeException e) {
            compensate(reserved, authToken);
            throw e;
        }
    }

    private void compensate(List<ReservedItem> reserved, String authToken) {
        for (ReservedItem r : reserved) {
            try {
                productClient.releaseStock(r.productId, r.quantity, authToken);
            } catch (RuntimeException e) {
                // Stock stays reserved — visible for ops reconciliation
                // instead of silently leaking inventory.
                log.error("Failed to release reserved stock for product {} "
                        + "(qty {}) during order compensation: {}",
                        r.productId, r.quantity, e.getMessage());
            }
        }
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrderById(UUID id, String requesterEmail, String requesterRole) {
        Order order = findOrderOrThrow(id);
        requireOwnershipOrAdmin(order, requesterEmail, requesterRole);
        return mapToResponse(order);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getMyOrders(String userEmail) {
        return orderRepository.findByUserEmailOrderByCreatedAtDesc(userEmail)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    public void requireAdmin(String role) {
        if (!"ADMIN".equals(role)) {
            throw new OrderException(403, "Admin access required");
        }
    }

    @Transactional(readOnly = true)
    public Page<OrderResponse> getAllOrders(Pageable pageable) {
        return orderRepository.findAll(pageable).map(this::mapToResponse);
    }

    @Transactional
    public OrderResponse updateStatus(UUID id, OrderStatus newStatus, String actorRole,
                                      String authToken) {
        if (!"ADMIN".equals(actorRole)) {
            throw new OrderException(403, "Only ADMIN can change order status");
        }

        Order order = findWithLockOrThrow(id);
        OrderStatus current = order.getStatus();

        if (!current.canTransitionTo(newStatus)) {
            throw new OrderException(409,
                    "Invalid status transition: " + current + " -> " + newStatus);
        }

        // Cancelling via the admin path must release reserved stock too,
        // same as the customer cancel endpoint.
        if (newStatus == OrderStatus.CANCELLED) {
            releaseReservedStock(order, authToken);
        }

        transitionTo(order, newStatus);
        Order saved = orderRepository.save(order);
        notifyStatusChange(saved, newStatus);
        return mapToResponse(saved);
    }

    // Internal callback from payment-service: a payment reached a terminal
    // outcome. SUCCESS confirms the order (walking PENDING -> PAYMENT_PENDING
    // -> CONFIRMED as needed); FAILED marks PAYMENT_FAILED so the customer
    // can retry payment while stock stays reserved. Idempotent — replaying
    // the same outcome is a no-op.
    @Transactional
    public OrderResponse applyPaymentOutcome(UUID id, String outcome) {
        OrderStatus target = switch (outcome == null ? "" : outcome) {
            case "SUCCESS" -> OrderStatus.CONFIRMED;
            case "FAILED" -> OrderStatus.PAYMENT_FAILED;
            default -> throw new OrderException(400, "outcome must be SUCCESS or FAILED");
        };

        Order order = findWithLockOrThrow(id);
        if (order.getStatus() == target) {
            return mapToResponse(order);
        }
        if (!isReachable(order.getStatus(), target)) {
            throw new OrderException(409, "Cannot apply payment outcome " + outcome
                    + " to order in status " + order.getStatus());
        }
        transitionTo(order, target);
        Order saved = orderRepository.save(order);
        if (target == OrderStatus.CONFIRMED) {
            notify(saved, "ORDER_CONFIRMATION", Map.of());
        } else if (target == OrderStatus.PAYMENT_FAILED) {
            notify(saved, "PAYMENT_FAILED",
                    Map.of("failure_reason", "Your payment could not be completed. You can retry from the order page."));
        }
        return mapToResponse(saved);
    }

    // BFS over the allowed-transition graph — the target may require
    // intermediate states (e.g. PENDING -> PAYMENT_PENDING -> CONFIRMED).
    private boolean isReachable(OrderStatus from, OrderStatus to) {
        Set<OrderStatus> visited = new HashSet<>();
        Deque<OrderStatus> queue = new ArrayDeque<>();
        queue.add(from);
        visited.add(from);
        while (!queue.isEmpty()) {
            OrderStatus current = queue.poll();
            for (OrderStatus next : OrderStatus.values()) {
                if (!visited.contains(next) && current.canTransitionTo(next)) {
                    if (next == to) {
                        return true;
                    }
                    visited.add(next);
                    queue.add(next);
                }
            }
        }
        return false;
    }

    @Transactional
    public void cancelOrder(UUID id, String requesterEmail, String requesterRole, String authToken) {
        Order order = findWithLockOrThrow(id);
        requireOwnershipOrAdmin(order, requesterEmail, requesterRole);

        OrderStatus current = order.getStatus();
        if (!current.canTransitionTo(OrderStatus.CANCELLED)) {
            throw new OrderException(409,
                    "Order cannot be cancelled in status: " + current);
        }

        releaseReservedStock(order, authToken);

        transitionTo(order, OrderStatus.CANCELLED);
        Order saved = orderRepository.save(order);
        notify(saved, "ORDER_CANCELLED", Map.of());
    }

    // Stock policy: units are reserved (decremented) at order creation and
    // stay reserved through PENDING -> PAYMENT_PENDING -> PAYMENT_FAILED so a
    // payment retry is always fulfillable. They are released exactly once,
    // when the order reaches CANCELLED.
    //
    // Retry safety: each item's release is tracked by a committed
    // stockReleased flag, so if the loop fails partway (e.g. item 2 of 3),
    // a retried cancel skips already-released items instead of
    // double-releasing them.
    private void releaseReservedStock(Order order, String authToken) {
        for (OrderItem item : order.getItems()) {
            if (item.isStockReleased()) {
                continue;
            }
            // Mark BEFORE the remote call: if the process dies between mark
            // and release the stock stays reserved (safe: undersell, never
            // oversell). If releaseStock throws we unmark so a retry works.
            stockReleaseTracker.markReleased(item.getId());
            try {
                productClient.releaseStock(item.getProductId(), item.getQuantity(), authToken);
            } catch (RuntimeException e) {
                stockReleaseTracker.markUnreleased(item.getId());
                log.error("Stock release failed for order {} item {} "
                        + "(product {}, qty {}) — marked unreleased for retry: {}",
                        order.getId(), item.getId(), item.getProductId(),
                        item.getQuantity(), e.getMessage());
                throw e;
            }
        }
    }

    // System-initiated cancel for the stale-order reconciler. Only PENDING
    // and PAYMENT_FAILED orders qualify — anything further along the
    // lifecycle is left for the normal flows. The row lock serializes
    // against a concurrent payment-status callback: whichever commits
    // first wins and the loser sees the final status.
    @Transactional
    public void cancelAbandonedOrder(UUID id) {
        Order order = findWithLockOrThrow(id);
        OrderStatus status = order.getStatus();
        if (status != OrderStatus.PENDING && status != OrderStatus.PAYMENT_FAILED) {
            return;
        }
        // No customer JWT exists for a background job; product-service
        // authorizes release by the internal token alone.
        releaseReservedStock(order, null);
        transitionTo(order, OrderStatus.CANCELLED);
        orderRepository.save(order);
        log.info("Reconciler cancelled abandoned order {}", id);
    }

    private Order findOrderOrThrow(UUID id) {
        return orderRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + id));
    }

    private Order findWithLockOrThrow(UUID id) {
        return orderRepository.findWithLockById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + id));
    }

    private void requireOwnershipOrAdmin(Order order, String email, String role) {
        boolean owner = order.getUserEmail().equals(email);
        boolean admin = "ADMIN".equals(role);
        if (!owner && !admin) {
            throw new OrderException(403, "You do not have access to this order");
        }
    }

    // Sets the status and stamps the matching milestone timestamp the
    // first time the order reaches it — later transitions never overwrite
    // an earlier stamp (e.g. a retried CONFIRMED keeps the original date).
    private void transitionTo(Order order, OrderStatus target) {
        order.setStatus(target);
        LocalDateTime now = LocalDateTime.now();
        switch (target) {
            case CONFIRMED -> {
                if (order.getConfirmedAt() == null) order.setConfirmedAt(now);
            }
            case SHIPPED -> {
                if (order.getShippedAt() == null) order.setShippedAt(now);
            }
            case DELIVERED -> {
                if (order.getDeliveredAt() == null) order.setDeliveredAt(now);
            }
            case CANCELLED -> {
                if (order.getCancelledAt() == null) order.setCancelledAt(now);
            }
            default -> { }
        }
    }

    // Maps an admin-driven status change to its customer notification.
    // PROCESSING/PAYMENT_* have no template — silently skipped.
    private void notifyStatusChange(Order order, OrderStatus newStatus) {
        String type = switch (newStatus) {
            case CONFIRMED -> "ORDER_CONFIRMATION";
            case SHIPPED -> "SHIPPING_UPDATE";
            case DELIVERED -> "DELIVERY_CONFIRMATION";
            case CANCELLED -> "ORDER_CANCELLED";
            default -> null;
        };
        if (type != null) {
            notify(order, type, Map.of());
        }
    }

    // Fire-and-forget notification dispatch. Never throws — the client
    // swallows transport errors, and the null guard keeps unit tests that
    // construct this service without the bean working.
    private void notify(Order order, String type, Map<String, Object> extra) {
        if (notificationClient == null) {
            return;
        }
        java.util.HashMap<String, Object> context = new java.util.HashMap<>();
        context.put("total_amount", order.getTotalAmount() != null
                ? order.getTotalAmount().toPlainString() : "0");
        context.put("currency", "INR");
        context.put("amount", order.getTotalAmount() != null
                ? order.getTotalAmount().toPlainString() : "0");
        context.putAll(extra);
        // Routine in-transit updates stay in the app inbox only; order
        // milestones (placed/confirmed/cancelled/delivered) also email.
        String channel = "SHIPPING_UPDATE".equals(type) ? "IN_APP" : "EMAIL";
        notificationClient.notify(order.getUserEmail(), type, order.getId(), context, channel);
    }

    private OrderResponse mapToResponse(Order order) {
        OrderResponse response = new OrderResponse();
        response.setId(order.getId());
        response.setUserEmail(order.getUserEmail());
        response.setStatus(order.getStatus());
        response.setTotalAmount(order.getTotalAmount());
        response.setCreatedAt(order.getCreatedAt());
        response.setUpdatedAt(order.getUpdatedAt());
        response.setConfirmedAt(order.getConfirmedAt());
        response.setShippedAt(order.getShippedAt());
        response.setDeliveredAt(order.getDeliveredAt());
        response.setCancelledAt(order.getCancelledAt());
        response.setItems(order.getItems().stream()
                .map(item -> new OrderItemResponse(
                        item.getProductId(),
                        item.getProductName(),
                        item.getUnitPrice(),
                        item.getQuantity(),
                        item.getSubtotal()))
                .toList());
        return response;
    }

    private record ReservedItem(Long productId, int quantity) {
    }
}
