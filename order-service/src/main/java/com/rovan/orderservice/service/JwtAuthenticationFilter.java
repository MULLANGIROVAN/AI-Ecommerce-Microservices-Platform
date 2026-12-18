package com.rovan.orderservice.service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.regex.Pattern;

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

    // payment-service -> order-service payment outcome callback.
    private static final Pattern PAYMENT_STATUS_PATH =
            Pattern.compile("/api/orders/[^/]+/payment-status");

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

        // Public endpoints: health check and actuator
        if (path.equals("/health") || path.startsWith("/actuator")) {
            filterChain.doFilter(request, response);
            return;
        }

        // Internal payment-outcome callback: service-to-service only,
        // authenticated by the shared internal token (constant-time),
        // never by a customer JWT.
        if (HttpMethod.POST.matches(method) && PAYMENT_STATUS_PATH.matcher(path).matches()) {
            String internalToken = request.getHeader("X-Internal-Token");
            boolean ok = internalServiceToken != null && !internalServiceToken.isBlank()
                    && internalToken != null
                    && MessageDigest.isEqual(
                            internalToken.getBytes(StandardCharsets.UTF_8),
                            internalServiceToken.getBytes(StandardCharsets.UTF_8));
            if (!ok) {
                response.sendError(HttpServletResponse.SC_UNAUTHORIZED,
                        "Invalid internal token");
                return;
            }
            request.setAttribute("userEmail", "internal-service");
            request.setAttribute("userRole", "INTERNAL_SERVICE");
            filterChain.doFilter(request, response);
            return;
        }

        // Every order endpoint requires a valid JWT — orders are
        // private data, so even GETs must be authenticated.
        String authHeader = request.getHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED,
                    "Missing or invalid Authorization header");
            return;
        }

        String token = authHeader.substring(7);

        if (!jwtService.isTokenValid(token)) {
            response.sendError(HttpServletResponse.SC_UNAUTHORIZED,
                    "Invalid or expired JWT");
            return;
        }

        Claims claims = jwtService.extractClaims(token);

        request.setAttribute("userEmail", claims.getSubject());
        request.setAttribute("userRole", claims.get("role", String.class));
        request.setAttribute("authToken", token);

        filterChain.doFilter(request, response);
    }
}
