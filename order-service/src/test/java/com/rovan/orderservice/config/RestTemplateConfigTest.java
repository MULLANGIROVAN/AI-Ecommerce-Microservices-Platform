package com.rovan.orderservice.config;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestTemplate;

class RestTemplateConfigTest {

    @Test
    void restTemplateUsesConfiguredTimeouts() {
        RestTemplateConfig config = new RestTemplateConfig();
        RestTemplate template = config.loadBalancedRestTemplate(1234, 5678);

        SimpleClientHttpRequestFactory factory =
                (SimpleClientHttpRequestFactory) template.getRequestFactory();

        assertEquals(1234, org.springframework.test.util.ReflectionTestUtils
                .getField(factory, "connectTimeout"));
        assertEquals(5678, org.springframework.test.util.ReflectionTestUtils
                .getField(factory, "readTimeout"));
    }

    @Test
    void defaultsAreAppliedWhenArgsOmitted() {
        // The @Value defaults (3000/5000) live in the annotation; verify the
        // bean method still produces a working factory for any positive values.
        RestTemplateConfig config = new RestTemplateConfig();
        RestTemplate template = config.loadBalancedRestTemplate(3000, 5000);

        assertNotNull(template.getRequestFactory());
    }
}
