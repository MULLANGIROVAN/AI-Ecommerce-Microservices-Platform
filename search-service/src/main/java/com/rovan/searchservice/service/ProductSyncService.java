package com.rovan.searchservice.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.locks.ReentrantLock;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.rovan.searchservice.dto.ProductDocument;
import com.rovan.searchservice.dto.ProductPageDto;
import com.rovan.searchservice.exception.SearchUnavailableException;
import com.rovan.searchservice.exception.SyncInProgressException;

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
    // Serializes syncs on this instance — concurrent runs can interleave
    // upstream fetches and stale-delete passes and delete freshly indexed docs.
    private final ReentrantLock syncLock = new ReentrantLock();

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
        return syncAll(false);
    }

    public SyncResult syncAll(boolean forceEmptyCatalog) {
        if (!syncLock.tryLock()) {
            throw new SyncInProgressException("A product index sync is already in progress");
        }
        try {
            return doSync(forceEmptyCatalog);
        } finally {
            syncLock.unlock();
        }
    }

    private SyncResult doSync(boolean forceEmptyCatalog) {
        List<ProductDocument> docs = new ArrayList<>();
        Set<Long> seenIds = new HashSet<>();

        int page = 0;
        int totalPages;
        long expectedTotal = -1;
        long lastTotal = -1;
        do {
            ProductPageDto dto = productClient.fetchPage(page, pageSize);
            if (dto == null || dto.content() == null) {
                break;
            }
            totalPages = dto.totalPages();
            if (expectedTotal < 0) {
                expectedTotal = dto.totalElements();
            }
            lastTotal = dto.totalElements();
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

        // Offset pagination is not stable under concurrent writes: if the
        // upstream catalog changed size mid-fetch, pages may have shifted and
        // seenIds can be incomplete — indexing/deleting on that basis could
        // remove valid documents. Abort and let the caller retry.
        if (expectedTotal >= 0 && lastTotal >= 0 && expectedTotal != lastTotal) {
            throw new SearchUnavailableException(
                    "Product catalog changed during sync (totalElements "
                            + expectedTotal + " -> " + lastTotal
                            + "); retry the sync");
        }

        // Bulk-upsert in chunks to keep request sizes sane.
        int indexed = 0;
        int chunkSize = 500;
        for (int i = 0; i < docs.size(); i += chunkSize) {
            indexed += indexRepository.indexAllSafe(
                    docs.subList(i, Math.min(i + chunkSize, docs.size())));
        }

        // Remove index documents for products deleted upstream.
        Set<Long> indexedIds = indexRepository.listIdsSafe();

        // Guard: an empty upstream result would delete the entire index. A
        // well-formed but wrong empty page (bad upstream, proxy truncation)
        // is indistinguishable from a genuinely empty catalog, so require an
        // explicit force flag before wiping everything.
        if (seenIds.isEmpty() && !indexedIds.isEmpty() && !forceEmptyCatalog) {
            log.warn("Upstream returned 0 products but the index holds {} documents — "
                    + "skipping stale-delete. Pass force=true to confirm an empty catalog.",
                    indexedIds.size());
            return new SyncResult(indexed, 0, 0);
        }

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
