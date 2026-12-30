package com.dzone.app.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedDeque;

/**
 * Lightweight in-memory sliding-window rate limiter protecting auth, password reset,
 * and payment endpoints from brute-force and abuse without external infrastructure.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final long WINDOW_MS = 60_000L;
    private static final int MAX_TRACKED_KEYS = 10_000;

    @org.springframework.beans.factory.annotation.Value("${dzone.rate-limit.enabled:true}")
    private boolean rateLimitEnabled = true;

    private final ConcurrentHashMap<String, Deque<Long>> buckets = new ConcurrentHashMap<>();

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!rateLimitEnabled) {
            filterChain.doFilter(request, response);
            return;
        }
        String uri = request.getRequestURI();
        String method = request.getMethod();
        if ("OPTIONS".equalsIgnoreCase(method)) {
            filterChain.doFilter(request, response);
            return;
        }

        int limit = resolveLimit(uri, method);
        if (limit <= 0) {
            filterChain.doFilter(request, response);
            return;
        }

        String bucketKey = resolveClientIp(request) + "|" + resolveBucketName(uri);
        long now = System.currentTimeMillis();

        if (buckets.size() > MAX_TRACKED_KEYS) {
            buckets.entrySet().removeIf(e -> {
                Deque<Long> q = e.getValue();
                Long last = q.peekLast();
                return last == null || (now - last) > WINDOW_MS;
            });
        }

        Deque<Long> timestamps = buckets.computeIfAbsent(bucketKey, k -> new ConcurrentLinkedDeque<>());
        boolean allowed;
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && (now - timestamps.peekFirst()) > WINDOW_MS) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= limit) {
                allowed = false;
            } else {
                timestamps.addLast(now);
                allowed = true;
            }
        }

        if (!allowed) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType("application/json");
            response.setHeader("Retry-After", "60");
            response.getWriter().write("{\"error\":\"Too many requests. Please wait a minute and try again.\"}");
            return;
        }

        filterChain.doFilter(request, response);
    }

    private int resolveLimit(String uri, String method) {
        if ("POST".equalsIgnoreCase(method) && uri.startsWith("/api/auth/forgot-password")) {
            return 5;
        }
        if ("POST".equalsIgnoreCase(method) && uri.startsWith("/api/auth/reset-password")) {
            return 10;
        }
        if (uri.startsWith("/api/auth/")) {
            return 25;
        }
        if ("POST".equalsIgnoreCase(method) && uri.startsWith("/api/payments/")) {
            return 30;
        }
        return 0;
    }

    private String resolveBucketName(String uri) {
        if (uri.startsWith("/api/auth/forgot-password")) return "auth_forgot";
        if (uri.startsWith("/api/auth/reset-password")) return "auth_reset";
        if (uri.startsWith("/api/auth/")) return "auth";
        if (uri.startsWith("/api/payments/")) return "payments";
        return "other";
    }

    private String resolveClientIp(HttpServletRequest req) {
        String forwarded = req.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        String ip = req.getRemoteAddr();
        return ip == null ? "unknown" : ip;
    }
}
