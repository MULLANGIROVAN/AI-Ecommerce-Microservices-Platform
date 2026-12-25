package com.rovan.apigateway.filter;

import com.rovan.apigateway.service.JwtService;
import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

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

        String path = request.getRequestURI();
        String method = request.getMethod();

        // Allow CORS preflight requests
        if ("OPTIONS".equalsIgnoreCase(method)) {
            filterChain.doFilter(request, response);
            return;
        }

        // Public authentication endpoints
        if (path.equals("/api/auth/register")
                || path.equals("/api/auth/login")) {

            filterChain.doFilter(request, response);
            return;
        }

        // Payment provider webhooks (POST only) carry no customer JWT —
        // they are authenticated downstream by signature verification.
        if ("POST".equalsIgnoreCase(method)
                && path.equals("/api/payments/webhook")) {
            filterChain.doFilter(request, response);
            return;
        }

        // Public product browsing (GET only) — includes reviews, which
        // are readable by anyone like the product itself.
        if ("GET".equalsIgnoreCase(method)
                && (path.equals("/api/products")
                || path.matches("/api/products/\\d+")
                || path.matches("/api/products/\\d+/reviews")
                || path.equals("/api/products/search")
                || path.matches("/api/products/category/[^/]+"))) {

            filterChain.doFilter(request, response);
            return;
        }

        // Public search browsing and health checks (GET only) — mirrors
        // the services' own public-read intent. POST /index/sync is NOT
        // whitelisted: it still needs a JWT here plus the internal token
        // at the service.
        if ("GET".equalsIgnoreCase(method)
                && (path.equals("/api/search/products")
                || path.matches("/api/search/products/[^/]+")
                || path.equals("/api/search/health")
                || path.equals("/api/recommendations/health"))) {

            filterChain.doFilter(request, response);
            return;
        }

        // Require a JWT for all other endpoints
        String authHeader = request.getHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            response.sendError(
                    HttpServletResponse.SC_UNAUTHORIZED,
                    "Authentication required"
            );
            return;
        }

        String token = authHeader.substring(7);

        if (!jwtService.isTokenValid(token)) {
            response.sendError(
                    HttpServletResponse.SC_UNAUTHORIZED,
                    "Invalid or expired JWT"
            );
            return;
        }

        // Product modifications require ADMIN — except review writes,
        // which any authenticated customer may perform (ownership is
        // enforced downstream by product-service).
        if (!"GET".equalsIgnoreCase(method)
                && (path.equals("/api/products")
                || (path.startsWith("/api/products/")
                    && !path.matches("/api/products/\\d+/reviews(/\\d+)?")))) {

            Claims claims = jwtService.extractClaims(token);
            String role = claims.get("role", String.class);

            if (!"ADMIN".equals(role)) {
                response.sendError(
                        HttpServletResponse.SC_FORBIDDEN,
                        "Admin access required"
                );
                return;
            }
        }

        filterChain.doFilter(request, response);
    }
}

