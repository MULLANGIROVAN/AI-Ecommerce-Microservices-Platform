package com.rovan.orderservice.service;

import com.rovan.orderservice.entity.OrderItem;
import com.rovan.orderservice.repository.OrderItemRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

// Marks per-item stock-release state in its OWN committed transaction.
// The flag must survive a failure later in the cancel loop; if it were
// saved in the caller's transaction, a rollback would erase the record
// that an item was already released -> double release on retry.
@Service
public class StockReleaseTracker {

    private final OrderItemRepository orderItemRepository;

    public StockReleaseTracker(OrderItemRepository orderItemRepository) {
        this.orderItemRepository = orderItemRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markReleased(Long itemId) {
        OrderItem item = orderItemRepository.findById(itemId).orElse(null);
        if (item != null) {
            item.setStockReleased(true);
            orderItemRepository.save(item);
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void markUnreleased(Long itemId) {
        OrderItem item = orderItemRepository.findById(itemId).orElse(null);
        if (item != null) {
            item.setStockReleased(false);
            orderItemRepository.save(item);
        }
    }
}
