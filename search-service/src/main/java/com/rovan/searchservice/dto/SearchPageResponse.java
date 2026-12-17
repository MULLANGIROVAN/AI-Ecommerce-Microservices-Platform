package com.rovan.searchservice.dto;

import java.util.List;

/** Page-shaped response, consistent with other services' pagination. */
public record SearchPageResponse(
        List<ProductDocument> content,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
}
