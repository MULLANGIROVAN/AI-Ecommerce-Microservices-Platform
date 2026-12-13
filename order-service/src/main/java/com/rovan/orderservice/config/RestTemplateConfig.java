package com.rovan.orderservice.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestTemplate;

@Configuration
public class RestTemplateConfig {

    // Without explicit timeouts a hung product-service would block order
    // threads indefinitely. Defaults are conservative for LAN/dev use.
    @Bean
    @LoadBalanced
    public RestTemplate loadBalancedRestTemplate(
            @Value("${product.client.connect-timeout-ms:3000}") int connectTimeoutMs,
            @Value("${product.client.read-timeout-ms:5000}") int readTimeoutMs) {

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(connectTimeoutMs);
        factory.setReadTimeout(readTimeoutMs);
        return new RestTemplate(factory);
    }
}
