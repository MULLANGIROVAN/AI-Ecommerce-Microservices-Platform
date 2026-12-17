package com.rovan.searchservice.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "search")
public record SearchProperties(
        String elasticsearchUrl,
        String elasticsearchApiKey,
        String productServiceUrl,
        String internalToken,
        int productPageSize,
        int connectTimeoutMs,
        int readTimeoutMs
) {
}
