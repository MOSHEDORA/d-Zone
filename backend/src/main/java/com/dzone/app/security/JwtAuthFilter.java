package com.dzone.app.security;

import com.dzone.app.repository.AppUserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtService jwtService;
    private final AuthHelper authHelper;
    private final AppUserRepository userRepo;

    public JwtAuthFilter(JwtService jwtService, AuthHelper authHelper, AppUserRepository userRepo) {
        this.jwtService = jwtService;
        this.authHelper = authHelper;
        this.userRepo = userRepo;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        String token = null;
        if (header != null && header.startsWith("Bearer ")) {
            token = header.substring(7).trim();
        } else if ("/api/events/stream".equals(request.getRequestURI())
                && request.getParameter("token") != null
                && !request.getParameter("token").isBlank()) {
            // Restrict query-param JWT strictly to SSE EventSource
            token = request.getParameter("token").trim();
        }

        if (token != null && !token.isBlank()) {
            try {
                AuthUserPrincipal principal = jwtService.parseToken(token);
                boolean isInactive = userRepo.findById(principal.uid())
                        .map(u -> "inactive".equalsIgnoreCase(u.getStatus()))
                        .orElse(false);
                if (isInactive) {
                    SecurityContextHolder.clearContext();
                } else {
                    var access = authHelper.resolveAccess(principal);
                    var authorities = new java.util.ArrayList<SimpleGrantedAuthority>();
                    authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
                    if (access.isAdmin()) {
                        authorities.add(new SimpleGrantedAuthority("ROLE_ADMIN"));
                    }
                    if (access.isEmployee()) {
                        authorities.add(new SimpleGrantedAuthority("ROLE_EMPLOYEE"));
                    }
                    var auth = new UsernamePasswordAuthenticationToken(principal, null, authorities);
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            } catch (Exception ignored) {
                SecurityContextHolder.clearContext();
            }
        }
        filterChain.doFilter(request, response);
    }
}
