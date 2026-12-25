package com.rovan.productservice.controller;

import com.rovan.productservice.dto.ReviewRequest;
import com.rovan.productservice.dto.ReviewResponse;
import com.rovan.productservice.service.ReviewService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/products/{productId}/reviews")
public class ReviewController {

    private final ReviewService reviewService;

    public ReviewController(ReviewService reviewService) {
        this.reviewService = reviewService;
    }

    // Public — anyone can read reviews.
    @GetMapping
    public List<ReviewResponse> listReviews(@PathVariable Long productId) {
        return reviewService.listReviews(productId);
    }

    // Any authenticated user may review (one per product — resubmitting
    // updates the existing review). Identity comes from the JWT.
    @PostMapping
    public ReviewResponse upsertReview(
            @PathVariable Long productId,
            @Valid @RequestBody ReviewRequest request,
            HttpServletRequest httpRequest) {

        return reviewService.upsertReview(
                productId,
                (String) httpRequest.getAttribute("userEmail"),
                request);
    }

    // Review owner or ADMIN only (enforced in service).
    @DeleteMapping("/{reviewId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteReview(
            @PathVariable Long productId,
            @PathVariable Long reviewId,
            HttpServletRequest httpRequest) {

        reviewService.deleteReview(
                productId,
                reviewId,
                (String) httpRequest.getAttribute("userEmail"),
                (String) httpRequest.getAttribute("userRole"));
    }
}
