package com.rovan.orderservice.dto;

import jakarta.validation.constraints.Size;

// Optional admin justification sent with a reject-cancel decision —
// surfaced to the customer in the notification.
public class RejectCancelRequest {

    @Size(max = 500, message = "reason must be at most 500 characters")
    private String reason;

    public RejectCancelRequest() {
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }
}
