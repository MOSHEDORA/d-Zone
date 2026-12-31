package com.dzone.app.security;

import com.dzone.app.config.AppProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;
    private final RateLimitFilter rateLimitFilter;
    private final AppProperties properties;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter, RateLimitFilter rateLimitFilter, AppProperties properties) {
        this.jwtAuthFilter = jwtAuthFilter;
        this.rateLimitFilter = rateLimitFilter;
        this.properties = properties;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .headers(headers -> headers
                        .frameOptions(frame -> frame.sameOrigin())
                        .contentTypeOptions(org.springframework.security.config.Customizer.withDefaults())
                        .referrerPolicy(rp -> rp.policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                )
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex.authenticationEntryPoint((req, res, authEx) -> {
                    res.setStatus(HttpStatus.UNAUTHORIZED.value());
                    res.setContentType("application/json");
                    res.getWriter().write("{\"error\":\"Authentication required. Please sign in.\"}");
                }))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/h2-console/**").permitAll()
                        .requestMatchers("/api/health", "/api/keepalive", "/api/infra/status", "/api/auth/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/search/products", "/api/catalog/health", "/api/catalog/online").permitAll()
                        .requestMatchers("/api/pymodel/smart-search", "/api/pymodel/assistant", "/api/pymodel/signal", "/api/agent/intake").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/store/products/**", "/api/store/product-images/**", "/api/store/sellers/**", "/api/store/coupons", "/api/store/recommendations").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/services/providers", "/api/services/offerings").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/reviews", "/api/sellers/scores").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/verticals/**").permitAll()
                        .requestMatchers(HttpMethod.GET,
                                "/api/kirana/health", "/api/kirana/products", "/api/kirana/sellers",
                                "/api/food/health", "/api/food/products", "/api/food/sellers",
                                "/api/pharmacy/health", "/api/pharmacy/products", "/api/pharmacy/sellers",
                                "/api/marketplace/health", "/api/marketplace/products", "/api/marketplace/sellers"
                        ).permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/geo-dispatch/config", "/api/geo-dispatch/reverse-geocode", "/api/geo-dispatch/locate", "/api/geo-dispatch/online-vendors", "/api/geo-dispatch/nearby-preview").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/delivery-pricing/quote", "/api/delivery-pricing/areas").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/payments/config", "/api/events/stream").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/logistics/partners", "/api/service-regions/public", "/api/service-regions/check").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/classifieds/listings", "/api/classifieds/listings/**", "/api/classifieds/images/**", "/api/classifieds/stats").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/volunteer/stats", "/api/volunteer/requests", "/api/volunteer/requests/*/commitments", "/api/volunteer/directory").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/features").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/affiliate/products", "/api/affiliate/products/**", "/api/affiliate/status", "/api/affiliate/programs", "/api/affiliate/go/**", "/api/price-history/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/price-alerts").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/payments/webhook", "/api/logistics/webhook/**").permitAll()
                        .requestMatchers("/api/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/**").permitAll()
                        .anyRequest().authenticated()
                )
                .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration cfg = new CorsConfiguration();
        List<String> origins = Arrays.stream(properties.getCors().getAllowedOrigins().split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
        cfg.setAllowedOriginPatterns(origins.isEmpty() ? List.of("*") : origins);
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("*"));
        cfg.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cfg);
        return source;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
