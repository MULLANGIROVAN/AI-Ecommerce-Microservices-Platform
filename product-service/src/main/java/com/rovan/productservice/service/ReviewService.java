package com.rovan.productservice.service;

import com.rovan.productservice.dto.ReviewRequest;
import com.rovan.productservice.dto.ReviewResponse;
import com.rovan.productservice.entity.Product;
import com.rovan.productservice.entity.ProductReview;
import com.rovan.productservice.exception.ResourceNotFoundException;
import com.rovan.productservice.repository.ProductRepository;
import com.rovan.productservice.repository.ProductReviewRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

@Service
public class ReviewService {

    private final ProductReviewRepository reviewRepository;
    private final ProductRepository productRepository;

    public ReviewService(ProductReviewRepository reviewRepository,
                         ProductRepository productRepository) {
        this.reviewRepository = reviewRepository;
        this.productRepository = productRepository;
    }

    @Transactional(readOnly = true)
    public List<ReviewResponse> listReviews(Long productId) {
        requireProduct(productId);
        return reviewRepository.findByProductIdOrderByCreatedAtDesc(productId)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    // One review per user per product — a second POST updates the
    // existing review instead of failing, so editing is just "submit
    // again". The product's denormalized rating is recalculated in the
    // same transaction.
    @Transactional
    public ReviewResponse upsertReview(Long productId, String userEmail, ReviewRequest request) {
        requireProduct(productId);

        ProductReview review = reviewRepository
                .findByProductIdAndUserEmail(productId, userEmail)
                .orElseGet(ProductReview::new);
        review.setProductId(productId);
        review.setUserEmail(userEmail);
        review.setRating(request.getRating());
        review.setComment(request.getComment());

        ProductReview saved = reviewRepository.save(review);
        recalculateRating(productId);
        return mapToResponse(saved);
    }

    @Transactional
    public void deleteReview(Long productId, Long reviewId, String userEmail, String userRole) {
        ProductReview review = reviewRepository.findById(reviewId)
                .orElseThrow(() -> new ResourceNotFoundException("Review not found: " + reviewId));
        if (!review.getProductId().equals(productId)) {
            throw new ResourceNotFoundException("Review not found: " + reviewId);
        }
        boolean owner = review.getUserEmail().equals(userEmail);
        if (!owner && !"ADMIN".equals(userRole)) {
            throw new com.rovan.productservice.exception.ForbiddenException(
                    "You can only delete your own reviews");
        }
        reviewRepository.delete(review);
        recalculateRating(productId);
    }

    private void recalculateRating(Long productId) {
        long count = reviewRepository.countByProductId(productId);
        Double avg = reviewRepository.avgRatingByProductId(productId);
        Product product = productRepository.findById(productId).orElse(null);
        if (product == null) {
            return;
        }
        if (count == 0 || avg == null) {
            product.setRatingAvg(null);
            product.setRatingCount(0);
        } else {
            product.setRatingAvg(
                    BigDecimal.valueOf(avg).setScale(2, RoundingMode.HALF_UP));
            product.setRatingCount((int) count);
        }
        productRepository.save(product);
    }

    private Product requireProduct(Long productId) {
        return productRepository.findById(productId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Product not found with id: " + productId));
    }

    private ReviewResponse mapToResponse(ProductReview review) {
        return new ReviewResponse(
                review.getId(),
                review.getProductId(),
                review.getUserEmail(),
                review.getRating(),
                review.getComment(),
                review.getCreatedAt());
    }
}
