package com.dzone.app.security;

import com.dzone.app.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Date;

@Service
public class JwtService {

    private final SecretKey secretKey;
    private final long expirationMs;

    public JwtService(AppProperties properties) {
        String rawSecret = properties.getJwt().getSecret();
        if (rawSecret == null || rawSecret.isBlank()) {
            rawSecret = "dzone-super-secret-jwt-key-change-in-production-2026-min-32-bytes";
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
