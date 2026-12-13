package com.rovan.orderservice.exception;

// Carries an HTTP status so the exception handler can respond correctly.
public class OrderException extends RuntimeException {

    private final int statusCode;

    public OrderException(int statusCode, String message) {
        super(message);
        this.statusCode = statusCode;
    }

    public int getStatusCode() {
        return statusCode;
    }
}
