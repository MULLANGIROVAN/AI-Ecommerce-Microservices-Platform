package com.rovan.searchservice.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.rovan.searchservice.dto.ProductDocument;
import com.rovan.searchservice.dto.ProductPageDto;
import com.rovan.searchservice.exception.SearchUnavailableException;

/**
 * Full synchronization: pull every product page from Product Service,
 * bulk-upsert into Elasticsearch (document _id = product id, so updates
 * overwrite and re-runs never duplicate), then delete index documents
 * whose product no longer exists upstream.
 */
@Service
public class ProductSyncService {

    private static final Logger log = LoggerFactory.getLogger(ProductSyncService.class);

    private final ProductClient productClient;
    private final ProductIndexRepository indexRepository;
    private final int pageSize;

    public ProductSyncService(ProductClient productClient,
                              ProductIndexRepository indexRepository,
                              com.rovan.searchservice.config.SearchProperties properties) {
        this.productClient = productClient;
        this.indexRepository = indexRepository;
        this.pageSize = properties.productPageSize();
    }

    public record SyncResult(int indexed, int deleted, int totalProducts) {
    }

    public SyncResult syncAll() {
        List<ProductDocument> docs = new ArrayList<>();
        Set<Long> seenIds = new HashSet<>();

        int page = 0;
        int totalPages;
        do {
            ProductPageDto dto = productClient.fetchPage(page, pageSize);
            if (dto == null || dto.content() == null) {
                break;
            }
            totalPages = dto.totalPages();
            for (ProductPageDto.ProductDto p : dto.content()) {
                if (p.id() == null || !seenIds.add(p.id())) {
                    continue; // skip null/duplicate ids defensively
                }
                docs.add(new ProductDocument(
                        p.id(), p.name(), p.description(),
                        p.price() != null ? p.price().doubleValue() : null,
                        p.category(), p.imageUrl(), p.stockQuantity()));
            }
            page++;
        } while (page < totalPages);

        // Bulk-upsert in chunks to keep request sizes sane.
        int indexed = 0;
        int chunkSize = 500;
        for (int i = 0; i < docs.size(); i += chunkSize) {
            indexed += indexRepository.indexAllSafe(
                    docs.subList(i, Math.min(i + chunkSize, docs.size())));
        }

        // Remove index documents for products deleted upstream.
        Set<Long> indexedIds = indexRepository.listIdsSafe();
        int deleted = 0;
        for (Long id : indexedIds) {
            if (!seenIds.contains(id)) {
                try {
                    indexRepository.deleteSafe(id);
                    deleted++;
                } catch (SearchUnavailableException e) {
                    log.warn("Failed to delete stale index doc {}: {}", id, e.getMessage());
                }
            }
        }

        log.info("Search sync complete: {} indexed, {} stale deleted, {} total upstream",
                indexed, deleted, seenIds.size());
        return new SyncResult(indexed, deleted, seenIds.size());
    }
}
