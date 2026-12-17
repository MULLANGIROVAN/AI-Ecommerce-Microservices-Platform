package com.rovan.searchservice.service;

import jakarta.annotation.PreDestroy;

import org.apache.hc.client5.http.impl.classic.CloseableHttpClient;
import org.apache.hc.client5.http.impl.classic.HttpClients;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.client.HttpComponentsClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import com.rovan.searchservice.config.SearchProperties;
import com.rovan.searchservice.dto.ProductPageDto;
import com.rovan.searchservice.exception.SearchUnavailableException;

/**
 * Reads products from Product Service over its public REST API.
 * Product Service remains the source of truth — we never touch its DB.
 */
@Component
public class ProductClient {

    private static final Logger log = LoggerFactory.getLogger(ProductClient.class);

    private final RestClient restClient;
    private final CloseableHttpClient httpClient;
    private final SearchProperties properties;

    public ProductClient(SearchProperties properties) {
        this.properties = properties;
        org.apache.hc.client5.http.config.RequestConfig requestConfig =
                org.apache.hc.client5.http.config.RequestConfig.custom()
                        .setConnectTimeout(
                                org.apache.hc.core5.util.Timeout.ofMilliseconds(properties.connectTimeoutMs()))
                        .setConnectionRequestTimeout(
                                org.apache.hc.core5.util.Timeout.ofMilliseconds(properties.connectTimeoutMs()))
                        .setResponseTimeout(
                                org.apache.hc.core5.util.Timeout.ofMilliseconds(properties.readTimeoutMs()))
                        .build();
        this.httpClient = HttpClients.custom()
                .setDefaultRequestConfig(requestConfig)
                .build();
        HttpComponentsClientHttpRequestFactory factory =
                new HttpComponentsClientHttpRequestFactory(this.httpClient);
        this.restClient = RestClient.builder()
                .baseUrl(properties.productServiceUrl())
                .requestFactory(factory)
                .build();
    }

    @PreDestroy
    public void shutdown() {
        try {
            httpClient.close();
        } catch (java.io.IOException e) {
            log.warn("Failed to close Product Service HTTP client: {}", e.getMessage());
        }
    }

    public ProductPageDto fetchPage(int page, int size) {
        try {
            return restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/api/products")
                            .queryParam("page", page)
                            .queryParam("size", size)
                            .queryParam("sort", "id,asc")
                            .build())
                    .retrieve()
                    .body(ProductPageDto.class);
        } catch (RestClientException e) {
            log.warn("Product Service fetch failed (page {}): {}", page, e.getMessage());
            throw new SearchUnavailableException("Product Service unavailable", e);
        }
    }
}
