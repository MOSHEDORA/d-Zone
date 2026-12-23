package com.dzone.app.service;

import com.dzone.app.config.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Function;

/**
 * Periodically pings the public Render health endpoint every 13 minutes (780,000 ms)
 * so Render free-tier web services receive inbound traffic under the 15-minute idle timeout.
 */
@Service
public class RenderKeepAliveService {

    private static final Logger log = LoggerFactory.getLogger(RenderKeepAliveService.class);

    private final AppProperties properties;
    private final HttpClient httpClient;
    private final Function<String, String> envLookup;

    private final AtomicLong pingCount = new AtomicLong(0);
    private volatile Instant lastPingAt;
    private volatile Integer lastStatusCode;
    private volatile String lastTargetUrl = "";
    private volatile String lastOutcome = "pending";
    private volatile String lastError = "";

    public RenderKeepAliveService(AppProperties properties) {
        this.properties = properties;
        this.envLookup = System::getenv;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(6))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    /**
     * Runs every 13 minutes (780,000 ms by default) after initial boot delay.
     */
    @Scheduled(
            fixedDelayString = "${dzone.keepalive.interval-ms:780000}",
            initialDelayString = "${dzone.keepalive.initial-delay-ms:120000}"
    )
    public void scheduledKeepAlive() {
        if (!properties.getKeepalive().isEnabled()) {
            return;
        }
        triggerPing(null);
    }

    public Map<String, Object> triggerPing(String overrideUrl) {
        if (!properties.getKeepalive().isEnabled() && (overrideUrl == null || overrideUrl.isBlank())) {
            lastOutcome = "disabled";
            return getStatus();
        }

        String targetUrl = resolveTargetUrl(overrideUrl);
        if (targetUrl.isBlank()) {
            lastOutcome = "skipped_no_external_url";
            lastError = "";
            return getStatus();
        }

        lastTargetUrl = targetUrl;
        lastPingAt = Instant.now();
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(targetUrl))
                    .GET()
                    .timeout(Duration.ofSeconds(8))
                    .header("User-Agent", "DZone-Render-KeepAlive/1.0")
                    .header("Accept", "application/json")
                    .build();
            HttpResponse<Void> response = httpClient.send(request, HttpResponse.BodyHandlers.discarding());
            lastStatusCode = response.statusCode();
            lastError = "";
            lastOutcome = (response.statusCode() >= 200 && response.statusCode() < 400) ? "ok" : "http_" + response.statusCode();
            pingCount.incrementAndGet();
            log.debug("Render keep-alive ping {} -> HTTP {}", targetUrl, response.statusCode());
        } catch (Exception ex) {
            lastStatusCode = null;
            lastError = ex.getClass().getSimpleName() + (ex.getMessage() != null ? ": " + ex.getMessage() : "");
            lastOutcome = "error";
            log.warn("Render keep-alive ping failed for {}: {}", targetUrl, lastError);
        }
        return getStatus();
    }

    public String resolveTargetUrl(String overrideUrl) {
        String candidate = overrideUrl != null && !overrideUrl.isBlank()
                ? overrideUrl.trim()
                : safeTrim(properties.getKeepalive().getTargetUrl());
        if (candidate.isBlank()) {
            candidate = safeTrim(envLookup.apply("RENDER_EXTERNAL_URL"));
        }
        if (candidate.isBlank()) {
            return "";
        }
        String clean = candidate.endsWith("/") ? candidate.substring(0, candidate.length() - 1) : candidate;
        if (clean.endsWith("/api/health") || clean.endsWith("/health")) {
            return clean;
        }
        return clean + "/api/health";
    }

    public Map<String, Object> getStatus() {
        long intervalMs = Math.max(60_000L, properties.getKeepalive().getIntervalMs());
        String resolvedUrl = resolveTargetUrl(null);
        Map<String, Object> status = new LinkedHashMap<>();
        status.put("enabled", properties.getKeepalive().isEnabled());
        status.put("intervalMs", intervalMs);
        status.put("intervalMinutes", Math.round(intervalMs / 60_000.0));
        status.put("configured", !resolvedUrl.isBlank());
        status.put("targetUrl", resolvedUrl);
        status.put("pingCount", pingCount.get());
        status.put("lastOutcome", lastOutcome);
        status.put("lastStatusCode", lastStatusCode);
        status.put("lastTargetUrl", lastTargetUrl);
        status.put("lastPingAt", lastPingAt != null ? lastPingAt.toString() : null);
        status.put("lastError", lastError);
        return status;
    }

    private static String safeTrim(String val) {
        return val == null ? "" : val.trim();
    }
}
