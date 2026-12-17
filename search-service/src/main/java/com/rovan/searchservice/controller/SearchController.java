package com.rovan.searchservice.controller;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.rovan.searchservice.config.SearchProperties;
import com.rovan.searchservice.dto.ProductDocument;
import com.rovan.searchservice.dto.SearchPageResponse;
import com.rovan.searchservice.service.ProductSearchService;
import com.rovan.searchservice.service.ProductSyncService;

import jakarta.servlet.http.HttpServletResponse;

@RestController
@RequestMapping("/api/search")
public class SearchController {

    private final ProductSearchService searchService;
    private final ProductSyncService syncService;
    private final SearchProperties properties;

    public SearchController(ProductSearchService searchService,
                            ProductSyncService syncService,
                            SearchProperties properties) {
        this.searchService = searchService;
        this.syncService = syncService;
        this.properties = properties;
    }

    @GetMapping("/products")
    public SearchPageResponse searchProducts(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Double minPrice,
            @RequestParam(required = false) Double maxPrice,
            @RequestParam(required = false) Boolean inStock,
            @RequestParam(required = false) String sortBy,
            @RequestParam(required = false) String sortDirection,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {

        return searchService.search(q, category, minPrice, maxPrice, inStock,
                sortBy, sortDirection, page, size);
    }

    @GetMapping("/products/{id}")
    public ResponseEntity<ProductDocument> getProduct(@PathVariable Long id) {
        ProductDocument doc = searchService.getById(id);
        return doc == null
                ? ResponseEntity.notFound().build()
                : ResponseEntity.ok(doc);
    }

    @GetMapping("/health")
    public ResponseEntity<java.util.Map<String, Object>> health(
            HttpServletResponse response) {
        boolean esUp = searchService.isHealthy();
        java.util.Map<String, Object> body = new java.util.HashMap<>();
        body.put("status", esUp ? "UP" : "DEGRADED");
        body.put("service", "search-service");
        body.put("elasticsearch", esUp ? "UP" : "DOWN");
        return ResponseEntity.status(esUp ? 200 : 503).body(body);
    }

    /**
     * Internal sync trigger — requires the shared service token.
     * Constant-time comparison; fails closed when unconfigured.
     */
    @PostMapping("/index/sync")
    public ResponseEntity<?> syncIndex(
            @RequestHeader(value = "X-Internal-Token", required = false) String token,
            @RequestParam(defaultValue = "false") boolean force) {

        String expected = properties.internalToken();
        boolean ok = expected != null && !expected.isBlank() && token != null
                && MessageDigest.isEqual(
                        token.getBytes(StandardCharsets.UTF_8),
                        expected.getBytes(StandardCharsets.UTF_8));
        if (!ok) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(java.util.Map.of(
                    "status", 401,
                    "error", "Unauthorized",
                    "message", "Invalid internal token"));
        }

        ProductSyncService.SyncResult result = syncService.syncAll(force);
        return ResponseEntity.ok(java.util.Map.of(
                "status", "SUCCESS",
                "indexed", result.indexed(),
                "deleted", result.deleted(),
                "totalProducts", result.totalProducts()));
    }
}
