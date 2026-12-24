package com.dzone.app.infra.kafka;

import com.dzone.app.config.AppProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class DzoneKafkaProducer {

    private static final Logger log = LoggerFactory.getLogger(DzoneKafkaProducer.class);

    private final AppProperties properties;
    private final ObjectProvider<KafkaTemplate<String, String>> kafkaTemplateProvider;
    private final ObjectMapper mapper;

    private final AtomicLong publishedCount = new AtomicLong();
    private final AtomicLong failedCount = new AtomicLong();
    private final AtomicLong fallbackCount = new AtomicLong();
    private final AtomicReference<String> lastPublishedAt = new AtomicReference<>("");
    private final AtomicReference<String> lastError = new AtomicReference<>("");

    public DzoneKafkaProducer(
            AppProperties properties,
            ObjectProvider<KafkaTemplate<String, String>> kafkaTemplateProvider,
            ObjectMapper mapper
    ) {
        this.properties = properties;
        this.kafkaTemplateProvider = kafkaTemplateProvider;
        this.mapper = mapper;
    }

    public boolean isEnabled() {
        return properties.getKafka().isEnabled();
    }

    /**
     * Publishes a structured event to Kafka if enabled and reachable.
     * Returns true when queued onto Kafka, false when caller should handle locally.
     */
    public boolean publish(KafkaEventMessage event, Runnable fallbackOnFailure) {
        if (!isEnabled()) {
            fallbackCount.incrementAndGet();
            return false;
        }
        KafkaTemplate<String, String> template = kafkaTemplateProvider.getIfAvailable();
        if (template == null) {
            fallbackCount.incrementAndGet();
            return false;
        }
        String kafkaTopic = properties.getKafka().resolveKafkaTopic(event.getTopic());
        String key = (event.getEntityId() != null && !event.getEntityId().isBlank())
                ? event.getEntityId()
                : event.getTopic();
        try {
            String json = mapper.writeValueAsString(event);
            template.send(kafkaTopic, key, json).whenComplete((res, ex) -> {
                if (ex != null) {
                    failedCount.incrementAndGet();
                    lastError.set(ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
                    log.warn("Kafka publish failed on topic {}: {} — delivering locally", kafkaTopic, lastError.get());
                    if (fallbackOnFailure != null) {
                        fallbackOnFailure.run();
                    }
                } else {
                    publishedCount.incrementAndGet();
                    lastPublishedAt.set(Instant.now().toString());
                    lastError.set("");
                }
            });
            return true;
        } catch (Exception ex) {
            failedCount.incrementAndGet();
            lastError.set(ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage());
            log.warn("Kafka serialization/send error on topic {}: {}", kafkaTopic, lastError.get());
            return false;
        }
    }

    public Map<String, Object> getStatus() {
        String prefix = properties.getKafka().getTopicPrefix();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("enabled", isEnabled());
        out.put("bootstrapServers", properties.getKafka().getBootstrapServers());
        out.put("groupId", properties.getKafka().getGroupId());
        out.put("topics", List.of(
                prefix + ".products",
                prefix + ".orders",
                prefix + ".delivery",
                prefix + ".services",
                prefix + ".notifications",
                prefix + ".general"
        ));
        out.put("publishedCount", publishedCount.get());
        out.put("failedCount", failedCount.get());
        out.put("fallbackCount", fallbackCount.get());
        out.put("lastPublishedAt", lastPublishedAt.get());
        out.put("lastError", lastError.get());
        return out;
    }
}
