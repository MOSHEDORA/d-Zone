package com.dzone.app.controller;

import com.dzone.app.service.RealtimeEventService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class RealtimeController {

    private final RealtimeEventService sse;

    public RealtimeController(RealtimeEventService sse) {
        this.sse = sse;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
                "ok", true,
                "backend", "java-spring-boot",
                "database", "sql-jpa",
                "timestamp", Instant.now().toString()
        );
    }

    @GetMapping("/events/stream")
    public SseEmitter stream() {
        return sse.subscribe();
    }
}
