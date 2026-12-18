package com.rovan.orderservice.service;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.rovan.orderservice.entity.OrderStatus;
import com.rovan.orderservice.repository.OrderRepository;

// Reclaims stock reserved by orders that never reached a payment outcome.
// createOrder reserves stock up front; if the process dies before the
// order row commits, or the customer simply abandons checkout, the units
// stay decremented forever. This job cancels PENDING orders older than
// the configured TTL and releases their reservations.
//
// Only PENDING and PAYMENT_FAILED are eligible: PAYMENT_PENDING may still
// have a live payment, and later states are the normal flows'
// responsibility. The TTL (default 24h) is far beyond any legitimate
// payment attempt window, so a SUCCESS callback racing this job is
// essentially impossible — and the row lock in cancelAbandonedOrder
// makes even that case serialize safely.
@Component
@ConditionalOnProperty(name = "order.reconcile.enabled", havingValue = "true", matchIfMissing = true)
public class OrderReconciliationJob {

    private static final Logger log = LoggerFactory.getLogger(OrderReconciliationJob.class);

    private final OrderRepository orderRepository;
    private final OrderService orderService;
    private final Duration pendingTtl;
    private final Duration failedTtl;
    private final int batchSize;

    public OrderReconciliationJob(
            OrderRepository orderRepository,
            OrderService orderService,
            @Value("${order.reconcile.pending-ttl:PT24H}") Duration pendingTtl,
            @Value("${order.reconcile.failed-ttl:PT72H}") Duration failedTtl,
            @Value("${order.reconcile.batch-size:100}") int batchSize) {
        this.orderRepository = orderRepository;
        this.orderService = orderService;
        this.pendingTtl = pendingTtl;
        this.failedTtl = failedTtl;
        this.batchSize = batchSize;
    }

    @Scheduled(fixedDelayString = "${order.reconcile.interval-ms:300000}",
               initialDelayString = "${order.reconcile.initial-delay-ms:120000}")
    public void reconcile() {
        // PENDING: abandoned checkout or a crash mid-create. PAYMENT_FAILED:
        // payment failed and was never retried within the (longer) TTL —
        // also retries any release that previously failed partway, since
        // cancelAbandonedOrder re-attempts unreleased items.
        reconcileStatus(OrderStatus.PENDING, LocalDateTime.now().minus(pendingTtl));
        reconcileStatus(OrderStatus.PAYMENT_FAILED, LocalDateTime.now().minus(failedTtl));
    }

    private void reconcileStatus(OrderStatus status, LocalDateTime cutoff) {
        List<UUID> staleIds = orderRepository
                .findByStatusAndCreatedAtBeforeOrderByCreatedAtAsc(
                        status, cutoff, PageRequest.of(0, batchSize))
                .stream().map(o -> o.getId()).toList();

        if (staleIds.isEmpty()) {
            return;
        }
        log.info("Reconciling {} stale {} order(s) older than {}", staleIds.size(), status, cutoff);

        int cancelled = 0;
        for (UUID id : staleIds) {
            try {
                orderService.cancelAbandonedOrder(id);
                cancelled++;
            } catch (Exception e) {
                // Leave for the next run — the order stays in its status
                // and its stock stays reserved (safe direction: undersell).
                log.warn("Reconciliation failed for order {}: {}", id, e.getMessage());
            }
        }
        log.info("Reconciliation complete: {} of {} {} order(s) cancelled",
                cancelled, staleIds.size(), status);
    }
}
