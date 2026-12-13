package com.rovan.orderservice.dto;

import jakarta.validation.constraints.NotNull;

import com.rovan.orderservice.entity.OrderStatus;

public class StatusUpdateRequest {

    @NotNull(message = "status is required")
    private OrderStatus status;

    public OrderStatus getStatus() {
        return status;
    }

    public void setStatus(OrderStatus status) {
        this.status = status;
    }
}
