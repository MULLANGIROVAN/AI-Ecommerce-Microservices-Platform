package com.rovan.searchservice.service;

import java.util.Set;

import org.springframework.stereotype.Service;

import com.rovan.searchservice.dto.ProductDocument;
import com.rovan.searchservice.dto.SearchPageResponse;
import com.rovan.searchservice.service.ProductIndexRepository.SearchCriteria;

@Service
public class ProductSearchService {

    private static final Set<String> SORT_FIELDS = Set.of("relevance", "price", "name", "newest");
    private static final Set<String> SORT_DIRECTIONS = Set.of("asc", "desc");
    private static final long MAX_RESULT_WINDOW = 10000;

    private final ProductIndexRepository indexRepository;

    public ProductSearchService(ProductIndexRepository indexRepository) {
        this.indexRepository = indexRepository;
    }

    public SearchPageResponse search(String q, String category,
                                     Double minPrice, Double maxPrice, Boolean inStock,
                                     String sortBy, String sortDirection,
                                     int page, int size) {
        validate(page, size, minPrice, maxPrice, sortBy, sortDirection);
        SearchCriteria criteria = new SearchCriteria(
                q, category, minPrice, maxPrice, inStock,
                sortBy == null ? "relevance" : sortBy.toLowerCase(),
                sortDirection == null ? "asc" : sortDirection.toLowerCase(),
                page, size);
        return indexRepository.searchPage(criteria);
    }

    public ProductDocument getById(Long id) {
        ProductDocument doc = indexRepository.getDocument(id);
        if (doc == null) {
            return null;
        }
        return doc;
    }

    public boolean isHealthy() {
        return indexRepository.ping();
    }

    private void validate(int page, int size, Double minPrice, Double maxPrice,
                          String sortBy, String sortDirection) {
        if (page < 0) {
            throw new IllegalArgumentException("page must be >= 0");
        }
        if (size < 1 || size > 100) {
            throw new IllegalArgumentException("size must be between 1 and 100");
        }
        // Elasticsearch index.max_result_window (default 10000) caps from+size;
        // beyond it ES errors — reject as a client error instead of a 503.
        if ((long) page * size + size > MAX_RESULT_WINDOW) {
            throw new IllegalArgumentException(
                    "page is too deep: page*size must not exceed " + MAX_RESULT_WINDOW);
        }
        if (minPrice != null && minPrice < 0) {
            throw new IllegalArgumentException("minPrice must be >= 0");
        }
        if (maxPrice != null && maxPrice < 0) {
            throw new IllegalArgumentException("maxPrice must be >= 0");
        }
        if (minPrice != null && maxPrice != null && minPrice > maxPrice) {
            throw new IllegalArgumentException("minPrice must not exceed maxPrice");
        }
        if (sortBy != null && !SORT_FIELDS.contains(sortBy.toLowerCase())) {
            throw new IllegalArgumentException(
                    "sortBy must be one of: " + String.join(", ", SORT_FIELDS));
        }
        if (sortDirection != null && !SORT_DIRECTIONS.contains(sortDirection.toLowerCase())) {
            throw new IllegalArgumentException("sortDirection must be 'asc' or 'desc'");
        }
    }
}
