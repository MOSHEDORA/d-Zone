package com.dzone.app.security;

public record AuthUserPrincipal(
        String uid,
        String email,
        String displayName,
        boolean emailVerified
) {}
