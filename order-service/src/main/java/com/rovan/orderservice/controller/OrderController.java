package com.rovan.orderservice.controller;

import com.rovan.orderservice.dto.OrderRequest;
import com.rovan.orderservice.dto.OrderResponse;
import com.rovan.orderservice.dto.PaymentStatusRequest;
import com.rovan.orderservice.dto.RejectCancelRequest;
import com.rovan.orderservice.dto.StatusUpdateRequest;
import com.rovan.orderservice.service.OrderService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    // Create an order — identity and prices are server-side only.
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public OrderResponse createOrder(
            @Valid @RequestBody OrderRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            HttpServletRequest httpRequest) {

        return orderService.createOrder(
                (String) httpRequest.getAttribute("userEmail"),
                request,
                (String) httpRequest.getAttribute("authToken"),
                idempotencyKey
        );
    }

    // All orders for the authenticated user.
    @GetMapping("/my-orders")
    public List<OrderResponse> getMyOrders(HttpServletRequest httpRequest) {
        return orderService.getMyOrders((String) httpRequest.getAttribute("userEmail"));
    }

    // Single order — owner or ADMIN only (enforced in service).
    @GetMapping("/{id}")
    public OrderResponse getOrderById(
            @PathVariable UUID id,
            HttpServletRequest httpRequest) {

        return orderService.getOrderById(
                id,
                (String) httpRequest.getAttribute("userEmail"),
                (String) httpRequest.getAttribute("userRole")
        );
    }

    // Paginated list of ALL orders — ADMIN only (enforced in service).
    @GetMapping
    public Page<OrderResponse> getAllOrders(
            @PageableDefault(size = 10, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable,
            HttpServletRequest httpRequest) {

        // Reuse the same ownership/admin gate: non-admins get 403.
        orderService.requireAdmin((String) httpRequest.getAttribute("userRole"));
        return orderService.getAllOrders(pageable);
    }

    // Admin-only status transition.
    @PatchMapping("/{id}/status")
    public OrderResponse updateStatus(
            @PathVariable UUID id,
            @Valid @RequestBody StatusUpdateRequest request,
            HttpServletRequest httpRequest) {

        return orderService.updateStatus(
                id,
                request.getStatus(),
                (String) httpRequest.getAttribute("userRole"),
                (String) httpRequest.getAttribute("authToken")
        );
    }

    // Internal payment-outcome callback — authenticated by the JWT filter
    // via X-Internal-Token (service-to-service), never a customer JWT.
    @PostMapping("/{id}/payment-status")
    public OrderResponse applyPaymentStatus(
            @PathVariable UUID id,
            @Valid @RequestBody PaymentStatusRequest request) {

        return orderService.applyPaymentOutcome(id, request.getOutcome());
    }

    // Owner (or admin) cancels an eligible order; stock is released.
    @PatchMapping("/{id}/cancel")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelOrder(
            @PathVariable UUID id,
            HttpServletRequest httpRequest) {

        orderService.cancelOrder(
                id,
                (String) httpRequest.getAttribute("userEmail"),
                (String) httpRequest.getAttribute("userRole"),
                (String) httpRequest.getAttribute("authToken")
        );
    }

    // Owner asks to cancel a confirmed/processing order — parks it in
    // CANCEL_REQUESTED until an admin approves (refund + cancel) or
    // rejects (restores the previous status).
    @PostMapping("/{id}/cancel-request")
    public OrderResponse requestCancel(
            @PathVariable UUID id,
            HttpServletRequest httpRequest) {

        return orderService.requestCancel(
                id,
                (String) httpRequest.getAttribute("userEmail"),
                (String) httpRequest.getAttribute("userRole")
        );
    }

    // Admin approves: refunds the successful payment, releases stock,
    // then cancels the order.
    @PostMapping("/{id}/approve-cancel")
    public OrderResponse approveCancel(
            @PathVariable UUID id,
            HttpServletRequest httpRequest) {

        return orderService.approveCancel(
                id,
                (String) httpRequest.getAttribute("userRole"),
                (String) httpRequest.getAttribute("authToken")
        );
    }

    // Admin rejects with an optional reason shown to the customer; the
    // order returns to its pre-request status.
    @PostMapping("/{id}/reject-cancel")
    public OrderResponse rejectCancel(
            @PathVariable UUID id,
            @RequestBody(required = false) @Valid RejectCancelRequest request,
            HttpServletRequest httpRequest) {

        return orderService.rejectCancel(
                id,
                (String) httpRequest.getAttribute("userRole"),
                request != null ? request.getReason() : null
        );
    }
}
