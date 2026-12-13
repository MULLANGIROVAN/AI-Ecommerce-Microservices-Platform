package com.rovan.orderservice.client;

import com.rovan.orderservice.exception.OrderException;
import com.rovan.orderservice.exception.ResourceNotFoundException;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestTemplate;

@Component
public class ProductClient {

    private final RestTemplate loadBalancedRestTemplate;

    public ProductClient(@Qualifier("loadBalancedRestTemplate") RestTemplate restTemplate) {
        this.loadBalancedRestTemplate = restTemplate;
    }

    // Calls product-service directly through Eureka (lb://PRODUCT-SERVICE),
    // bypassing the gateway. Product GETs are public; stock operations
    // forward the customer's JWT, which product-service accepts for
    // reserve/release endpoints.
    public ProductInfo getProduct(Long productId) {
        try {
            ResponseEntity<ProductInfo> response = loadBalancedRestTemplate.exchange(
                    "http://PRODUCT-SERVICE/api/products/{id}",
                    HttpMethod.GET,
                    null,
                    ProductInfo.class,
                    productId
            );
            return response.getBody();
        } catch (HttpClientErrorException.NotFound e) {
            throw new ResourceNotFoundException("Product not found: " + productId);
        }
    }

    public ProductInfo reserveStock(Long productId, int quantity, String authToken) {
        return postStockOp(productId, "reserve", quantity, authToken);
    }

    public ProductInfo releaseStock(Long productId, int quantity, String authToken) {
        return postStockOp(productId, "release", quantity, authToken);
    }

    private ProductInfo postStockOp(Long productId, String op, int quantity, String authToken) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(authToken);
        HttpEntity<Void> entity = new HttpEntity<>(headers);

        try {
            ResponseEntity<ProductInfo> response = loadBalancedRestTemplate.exchange(
                    "http://PRODUCT-SERVICE/api/products/{id}/{op}?quantity={qty}",
                    HttpMethod.POST,
                    entity,
                    ProductInfo.class,
                    productId, op, quantity
            );
            return response.getBody();
        } catch (HttpClientErrorException.Conflict e) {
            throw new OrderException(409, "Insufficient stock for product: " + productId);
        } catch (HttpClientErrorException.NotFound e) {
            throw new ResourceNotFoundException("Product not found: " + productId);
        }
    }
}
