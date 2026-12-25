package com.rovan.productservice.repository;

import com.rovan.productservice.entity.ProductReview;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductReviewRepository extends JpaRepository<ProductReview, Long> {

    List<ProductReview> findByProductIdOrderByCreatedAtDesc(Long productId);

    Optional<ProductReview> findByProductIdAndUserEmail(Long productId, String userEmail);

    long countByProductId(Long productId);

    // Aggregate for the denormalized ratingAvg/ratingCount on Product —
    // recomputed in the same transaction as every review write.
    @Query("SELECT AVG(r.rating) FROM ProductReview r WHERE r.productId = :productId")
    Double avgRatingByProductId(@Param("productId") Long productId);
}
