package com.dzone.app.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Converts Render / Heroku style DATABASE_URL values (`postgres://user:pass@host[:port]/db`)
 * into a standard Spring Boot JDBC DataSource configuration automatically.
 */
public class RenderDatabaseUrlPostProcessor implements EnvironmentPostProcessor, Ordered {

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        String rawUrl = environment.getProperty("DATABASE_URL");
        if (rawUrl == null || rawUrl.isBlank()) {
            rawUrl = environment.getProperty("spring.datasource.url");
        }
        if (rawUrl == null) {
            return;
        }
        String trimmed = rawUrl.trim();
        if (!trimmed.startsWith("postgres://") && !trimmed.startsWith("postgresql://")) {
            return;
        }

        try {
            URI uri = URI.create(trimmed);
            String host = uri.getHost();
            if (host == null || host.isBlank()) {
                return;
            }
            int port = uri.getPort() > 0 ? uri.getPort() : 5432;
            String path = uri.getRawPath();
            String dbName = (path != null && path.startsWith("/")) ? path.substring(1) : (path == null ? "dzone" : path);
            String query = uri.getRawQuery();

            StringBuilder jdbc = new StringBuilder("jdbc:postgresql://")
                    .append(host)
                    .append(":")
                    .append(port)
                    .append("/")
                    .append(dbName);

            boolean isLocalHost = "localhost".equalsIgnoreCase(host) || "127.0.0.1".equals(host);
            if (query != null && !query.isBlank()) {
                jdbc.append("?").append(query);
                if (!isLocalHost && !query.contains("sslmode=")) {
                    jdbc.append("&sslmode=require");
                }
            } else if (!isLocalHost) {
                jdbc.append("?sslmode=require");
            }

            Map<String, Object> overrides = new HashMap<>();
            overrides.put("spring.datasource.url", jdbc.toString());
            overrides.put("spring.datasource.driver-class-name", "org.postgresql.Driver");
            overrides.put("spring.jpa.database-platform", "org.hibernate.dialect.PostgreSQLDialect");

            String userInfo = uri.getRawUserInfo();
            if (userInfo != null && !userInfo.isBlank()) {
                int colon = userInfo.indexOf(':');
                String username = colon >= 0 ? userInfo.substring(0, colon) : userInfo;
                String password = colon >= 0 ? userInfo.substring(colon + 1) : "";
                overrides.put("spring.datasource.username", URLDecoder.decode(username, StandardCharsets.UTF_8));
                overrides.put("spring.datasource.password", URLDecoder.decode(password, StandardCharsets.UTF_8));
            }

            environment.getPropertySources().addFirst(
                    new MapPropertySource("renderDatabaseUrlPropertySource", overrides)
            );
        } catch (IllegalArgumentException ignored) {
            // Preserve existing datasource config if URI is invalid
        }
    }

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 10;
    }
}
