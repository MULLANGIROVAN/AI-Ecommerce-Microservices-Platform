package com.rovan.orderservice.repository;

import com.rovan.orderservice.entity.Order;
import com.rovan.orderservice.entity.OrderStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface OrderRepository extends JpaRepository<Order, UUID> {

    List<Order> findByUserEmailOrderByCreatedAtDesc(String userEmail);

    Page<Order> findAll(Pageable pageable);

    Optional<Order> findByIdempotencyKey(String idempotencyKey);

    // Row lock for status-mutating paths (payment callback, cancel,
    // reconciliation) so concurrent transitions serialize instead of
    // racing read-modify-write.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM Order o WHERE o.id = :id")
    Optional<Order> findWithLockById(@Param("id") UUID id);

    List<Order> findByStatusAndCreatedAtBeforeOrderByCreatedAtAsc(
            OrderStatus status, LocalDateTime createdAt, Pageable pageable);
}
