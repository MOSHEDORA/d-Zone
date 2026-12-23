package com.dzone.app.controller;

import com.dzone.app.security.AuthHelper;
import com.dzone.app.service.RealtimeEventService;
import com.dzone.app.service.RenderKeepAliveService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class RealtimeController {

    private final RealtimeEventService sse;
    private final RenderKeepAliveService keepAliveService;
    private final AuthHelper authHelper;

    public RealtimeController(
            RealtimeEventService sse,
            RenderKeepAliveService keepAliveService,
            AuthHelper authHelper
    ) {
        this.sse = sse;
        this.keepAliveService = keepAliveService;
        this.authHelper = authHelper;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("ok", true);
        payload.put("backend", "java-spring-boot");
        payload.put("database", "sql-jpa");
        payload.put("timestamp", Instant.now().toString());
        payload.put("keepAlive", keepAliveService.getStatus());
        return payload;
    }

    @GetMapping("/keepalive")
    public Map<String, Object> keepAliveStatus() {
        return keepAliveService.getStatus();
    }

    @PostMapping("/keepalive/trigger")
    public Map<String, Object> triggerKeepAlive() {
        authHelper.requireAdmin();
        return keepAliveService.triggerPing(null);
    }

    @GetMapping("/events/stream")
    public SseEmitter stream() {
        return sse.subscribe();
    }
}
