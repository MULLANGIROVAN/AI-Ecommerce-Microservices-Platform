package com.rovan.productservice.service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final String internalServiceToken;

    public JwtAuthenticationFilter(JwtService jwtService,
                                   @Value("${internal.service.token}") String internalServiceToken) {
        this.jwtService = jwtService;
        this.internalServiceToken = internalServiceToken;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {

        String method = request.getMethod();
        String path = request.getServletPath();

        // Only guard product endpoints; let everything else through
        if (!path.startsWith("/api/products")) {
            filterChain.doFilter(request, response);
            return;
        }

        // Allow public GET requests
        if (HttpMethod.GET.matches(method)) {
            filterChain.doFilter(request, response);
            return;
        }

        // Stock operations are service-to-service calls from order-service.
        // release is authorized by the internal token alone — it can only
        // return stock to inventory and can never oversell, which lets
        // background jobs (stale-order reconciliation) release reservations
        // after the customer's JWT has expired. reserve still requires a
        // valid customer JWT in addition to the internal token.
        boolean isStockOperation = path.matches("/api/products/\\d+/(reserve|release)");
        boolean isReleaseOperation = path.matches("/api/products/\\d+/release");
        // Reviews are customer-facing: any authenticated user may create
        // or delete their own — ownership/ADMIN is enforced in the service.
        boolean isReviewOperation = path.matches("/api/products/\\d+/reviews(/\\d+)?");

        if (isStockOperation) {
            String internalToken = request.getHeader("X-Internal-Token");
            boolean internalOk = internalServiceToken != null && !internalServiceToken.isBlank()
                    && internalToken != null
                    && MessageDigest.isEqual(
                            internalToken.getBytes(StandardCharsets.UTF_8),
                            internalServiceToken.getBytes(StandardCharsets.UTF_8));
            if (!internalOk) {
                response.sendError(HttpServletResponse.SC_FORBIDDEN,
                        "Internal service token required");
                return;
            }
            if (isReleaseOperation) {
                request.setAttribute("userEmail", "internal-service");
                request.setAttribute("userRole", "INTERNAL_SERVICE");
                filterChain.doFilter(request, response);
                return;
            }
        }

        // Extract Authorization header
        String authHeader = request.getHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED,
                    "Missing or invalid Authorization header");
            return;
        }

        String token = authHeader.substring(7);

        // Validate JWT
        if (!jwtService.isTokenValid(token)) {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED,
                    "Invalid or expired JWT");
            return;
        }

        Claims claims = jwtService.extractClaims(token);

        String email = claims.getSubject();
        String role = claims.get("role", String.class);

        // Only ADMIN can modify products — except stock ops (internal
        // token above) and reviews (any authenticated customer).
        if (!isStockOperation && !isReviewOperation && !"ADMIN".equals(role)) {
            response.sendError(HttpServletResponse.SC_FORBIDDEN,
                    "Only ADMIN can modify products");
            return;
        }

        // Store user information for downstream use
        request.setAttribute("userEmail", email);
        request.setAttribute("userRole", role);

        filterChain.doFilter(request, response);
    }
}