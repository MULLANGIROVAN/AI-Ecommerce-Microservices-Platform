package com.rovan.productservice.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.nio.charset.StandardCharsets;

import javax.crypto.SecretKey;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.FilterChain;

class JwtAuthenticationFilterTest {

    private static final String JWT_SECRET = "test-secret-key-for-unit-tests-only-123456";
    private static final String INTERNAL_TOKEN = "test-internal-token";

    private JwtAuthenticationFilter filter;
    private FilterChain chain;

    @BeforeEach
    void setUp() {
        JwtService jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "secretKey", JWT_SECRET);
        filter = new JwtAuthenticationFilter(jwtService, INTERNAL_TOKEN);
        chain = mock(FilterChain.class);
    }

    private String tokenFor(String role) {
        SecretKey key = Keys.hmacShaKeyFor(JWT_SECRET.getBytes(StandardCharsets.UTF_8));
        return Jwts.builder()
                .subject("user@example.com")
                .claim("role", role)
                .signWith(key)
                .compact();
    }

    private MockHttpServletRequest reserveRequest(String role, String internalToken) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/products/1/reserve");
        request.setServletPath("/api/products/1/reserve");
        request.addHeader("Authorization", "Bearer " + tokenFor(role));
        if (internalToken != null) {
            request.addHeader("X-Internal-Token", internalToken);
        }
        return request;
    }

    @Test
    void reserveWithoutInternalTokenIsForbidden() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(reserveRequest("USER", null), response, chain);

        assertEquals(403, response.getStatus());
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    void reserveWithWrongInternalTokenIsForbidden() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(reserveRequest("USER", "wrong-token"), response, chain);

        assertEquals(403, response.getStatus());
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    void reserveWithValidJwtAndInternalTokenPasses() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(reserveRequest("USER", INTERNAL_TOKEN), response, chain);

        assertEquals(200, response.getStatus());
        verify(chain).doFilter(any(), any());
    }

    @Test
    void reserveWithoutJwtIsUnauthorized() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/products/1/reserve");
        request.setServletPath("/api/products/1/reserve");
        request.addHeader("X-Internal-Token", INTERNAL_TOKEN);
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, chain);

        assertEquals(401, response.getStatus());
        verify(chain, never()).doFilter(any(), any());
    }

    private MockHttpServletRequest releaseRequest(String internalToken, boolean withJwt) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/products/1/release");
        request.setServletPath("/api/products/1/release");
        if (withJwt) {
            request.addHeader("Authorization", "Bearer " + tokenFor("USER"));
        }
        if (internalToken != null) {
            request.addHeader("X-Internal-Token", internalToken);
        }
        return request;
    }

    @Test
    void releaseWithInternalTokenOnlyPasses() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(releaseRequest(INTERNAL_TOKEN, false), response, chain);

        assertEquals(200, response.getStatus());
        verify(chain).doFilter(any(), any());
    }

    @Test
    void releaseWithoutInternalTokenIsForbiddenEvenWithJwt() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(releaseRequest(null, true), response, chain);

        assertEquals(403, response.getStatus());
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    void releaseWithWrongInternalTokenIsForbidden() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(releaseRequest("wrong-token", true), response, chain);

        assertEquals(403, response.getStatus());
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    void normalProductWriteStillRequiresAdmin() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/products");
        request.setServletPath("/api/products");
        request.addHeader("Authorization", "Bearer " + tokenFor("USER"));
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, chain);

        assertEquals(403, response.getStatus());
        verify(chain, never()).doFilter(any(), any());
    }

    @Test
    void publicProductGetPassesWithoutToken() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/products/1");
        request.setServletPath("/api/products/1");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, chain);

        verify(chain).doFilter(any(), any());
    }
}
