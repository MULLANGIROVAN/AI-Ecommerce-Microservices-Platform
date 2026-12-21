package com.rovan.searchservice.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import java.util.Date;

import javax.crypto.SecretKey;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

class JwtServiceTest {

    private static final String SECRET = "test-secret-key-for-search-service-jwt-tests-0123456789";

    private JwtService jwtService;
    private SecretKey signingKey;

    @BeforeEach
    void setUp() {
        jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "secretKey", SECRET);
        signingKey = Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8));
    }

    private String token(Date issuedAt, Date expiration, String subject, SecretKey key) {
        var builder = Jwts.builder().issuedAt(issuedAt);
        if (expiration != null) {
            builder.expiration(expiration);
        }
        if (subject != null) {
            builder.subject(subject);
        }
        return builder.signWith(key).compact();
    }

    @Test
    void acceptsValidUnexpiredToken() {
        String token = token(new Date(), new Date(System.currentTimeMillis() + 3600_000),
                "user@example.com", signingKey);
        assertTrue(jwtService.isTokenValid(token));
        Claims claims = jwtService.extractClaims(token);
        assertEquals("user@example.com", claims.getSubject());
        assertNotNull(claims.getExpiration());
    }

    @Test
    void rejectsExpiredToken() {
        String token = token(new Date(System.currentTimeMillis() - 7200_000),
                new Date(System.currentTimeMillis() - 3600_000), "user@example.com", signingKey);
        assertFalse(jwtService.isTokenValid(token));
    }

    @Test
    void rejectsTokenWithoutExpiration() {
        // jjwt requires exp by default? No — build() without require allows
        // missing exp, so isTokenValid must reject it via the claims check.
        String token = token(new Date(), null, "user@example.com", signingKey);
        assertFalse(jwtService.isTokenValid(token));
    }

    @Test
    void rejectsTokenWithoutSubject() {
        String token = token(new Date(), new Date(System.currentTimeMillis() + 3600_000),
                null, signingKey);
        assertFalse(jwtService.isTokenValid(token));
    }

    @Test
    void rejectsInvalidSignature() {
        SecretKey otherKey = Keys.hmacShaKeyFor(
                "a-completely-different-secret-key-0123456789abcdef".getBytes(StandardCharsets.UTF_8));
        String token = token(new Date(), new Date(System.currentTimeMillis() + 3600_000),
                "user@example.com", otherKey);
        assertFalse(jwtService.isTokenValid(token));
    }

    @Test
    void rejectsMalformedToken() {
        assertFalse(jwtService.isTokenValid("not.a.jwt"));
        assertFalse(jwtService.isTokenValid(""));
        assertFalse(jwtService.isTokenValid("garbage"));
    }
}
