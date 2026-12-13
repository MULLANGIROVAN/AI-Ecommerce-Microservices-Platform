package com.rovan.productservice.service;

import java.io.IOException;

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

    public JwtAuthenticationFilter(JwtService jwtService) {
        this.jwtService = jwtService;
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

        // Stock reserve/release endpoints are called by order-service on
        // behalf of customers — any valid token is allowed, not just ADMIN.
        boolean isStockOperation = path.matches("/api/products/\\d+/(reserve|release)");

        // Only ADMIN can modify products
        if (!isStockOperation && !"ADMIN".equals(role)) {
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