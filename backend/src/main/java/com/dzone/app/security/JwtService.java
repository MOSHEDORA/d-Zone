package com.dzone.app.security;

import com.dzone.app.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Date;

@Service
public class JwtService {

    private static final String DEV_FALLBACK_SECRET = "dzone-super-secret-jwt-key-change-in-production-2026-min-32-bytes";

    private final SecretKey secretKey;
    private final long expirationMs;

    public JwtService(AppProperties properties, Environment env) {
        String rawSecret = properties.getJwt().getSecret();
        boolean isProd = Arrays.stream(env.getActiveProfiles())
                .anyMatch(p -> "postgres".equalsIgnoreCase(p) || "prod".equalsIgnoreCase(p) || "production".equalsIgnoreCase(p));
        if (rawSecret == null || rawSecret.isBlank()) {
            if (isProd) {
                throw new IllegalStateException("JWT_SECRET must be set to a strong secret (>= 32 chars) in production.");
            }
            rawSecret = DEV_FALLBACK_SECRET;
        } else if (isProd && (DEV_FALLBACK_SECRET.equals(rawSecret.trim()) || rawSecret.trim().length() < 32)) {
            throw new IllegalStateException("JWT_SECRET in production must not use the default value and must be at least 32 characters.");
        }
        byte[] keyBytes;
        try {
            keyBytes = MessageDigest.getInstance("SHA-256")
                    .digest(rawSecret.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            keyBytes = rawSecret.getBytes(StandardCharsets.UTF_8);
        }
        this.secretKey = Keys.hmacShaKeyFor(keyBytes);
        this.expirationMs = properties.getJwt().getExpirationMs();
    }

    public String generateToken(AuthUserPrincipal principal) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + expirationMs);
        return Jwts.builder()
                .subject(principal.uid())
                .claim("email", principal.email())
                .claim("name", principal.displayName())
                .claim("emailVerified", principal.emailVerified())
                .issuedAt(now)
                .expiration(expiry)
                .signWith(secretKey)
                .compact();
    }

    public AuthUserPrincipal parseToken(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
        String uid = claims.getSubject();
        String email = claims.get("email", String.class);
        String name = claims.get("name", String.class);
        Boolean verified = claims.get("emailVerified", Boolean.class);
        return new AuthUserPrincipal(
                uid,
                email == null ? "" : email,
                name == null ? "" : name,
                verified == null || verified
        );
    }
}
