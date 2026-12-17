package com.rovan.searchservice.dto;

import java.math.BigDecimal;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Mirrors Spring Data Page<ProductResponse> returned by product-service. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ProductPageDto(
        List<ProductDto> content,
        int number,
        int size,
        long totalElements,
        int totalPages
) {
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ProductDto(
            Long id,
            String name,
            String description,
            BigDecimal price,
            String category,
            String imageUrl,
            Integer stockQuantity
    ) {
    }
}
