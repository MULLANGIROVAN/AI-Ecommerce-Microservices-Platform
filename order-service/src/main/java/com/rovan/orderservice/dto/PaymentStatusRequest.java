package com.rovan.orderservice.dto;

import jakarta.validation.constraints.NotBlank;

public class PaymentStatusRequest {

    @NotBlank(message = "outcome is required")
    private String outcome;

    public PaymentStatusRequest() {
    }

    public String getOutcome() {
        return outcome;
    }

    public void setOutcome(String outcome) {
        this.outcome = outcome;
    }
}
