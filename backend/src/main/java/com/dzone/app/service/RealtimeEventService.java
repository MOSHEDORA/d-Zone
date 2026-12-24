package com.dzone.app.service;

import com.dzone.app.infra.kafka.DzoneKafkaProducer;
import com.dzone.app.infra.kafka.KafkaEventMessage;
import com.dzone.app.infra.solr.SolrSearchService;
import com.dzone.app.repository.ProductRepository;
import com.dzone.app.repository.SellerStoreRepository;
import com.dzone.app.repository.VendorLocationRepository;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class RealtimeEventService {

    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();
    private final DzoneKafkaProducer kafkaProducer;
    private final SolrSearchService solrSearchService;
    private final ProductRepository productRepo;
    private final SellerStoreRepository sellerRepo;
    private final VendorLocationRepository vendorLocationRepo;

    public RealtimeEventService(
            DzoneKafkaProducer kafkaProducer,
            SolrSearchService solrSearchService,
            ProductRepository productRepo,
            SellerStoreRepository sellerRepo,
            VendorLocationRepository vendorLocationRepo
    ) {
        this.kafkaProducer = kafkaProducer;
        this.solrSearchService = solrSearchService;
        this.productRepo = productRepo;
        this.sellerRepo = sellerRepo;
        this.vendorLocationRepo = vendorLocationRepo;
    }

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(0L);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(e -> emitters.remove(emitter));
        try {
            emitter.send(SseEmitter.event().name("connected").data(Map.of("ok", true)));
        } catch (IOException e) {
            emitters.remove(emitter);
        }
        return emitter;
    }

    /**
     * Publishes a domain event through Apache Kafka when enabled, falling back
     * seamlessly to direct in-process SSE delivery when Kafka is disabled or unreachable.
     */
    public void publish(String topic, String targetUid) {
        publishEvent(topic, targetUid, "", "sync");
    }

    public void publishEvent(String topic, String targetUid, String entityId, String action) {
        KafkaEventMessage event = new KafkaEventMessage(topic, targetUid, entityId, action);
        Runnable localFallback = () -> {
            deliverLocally(topic, targetUid);
            if ("products".equalsIgnoreCase(topic) && solrSearchService.isEnabled()) {
                syncSolrLocally(entityId, action);
            }
        };
        boolean sentToKafka = kafkaProducer.publish(event, localFallback);
        if (!sentToKafka) {
            localFallback.run();
        }
    }

    public void deliverLocally(String topic, String targetUid) {
        Map<String, Object> payload = Map.of(
                "topic", topic,
                "targetUid", targetUid == null ? "" : targetUid,
                "ts", System.currentTimeMillis()
        );
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().name("sync").data(payload));
            } catch (Exception e) {
                emitters.remove(emitter);
            }
        }
    }

    private void syncSolrLocally(String productId, String action) {
        String cleanAction = action == null ? "" : action.toLowerCase();
        CompletableFuture.runAsync(() -> {
            if ("delete".equals(cleanAction) && productId != null && !productId.isBlank()) {
                solrSearchService.deleteProduct(productId);
            } else if ("upsert".equals(cleanAction) && productId != null && !productId.isBlank()) {
                productRepo.findById(productId).ifPresentOrElse(
                        p -> {
                            if ("active".equalsIgnoreCase(p.getStatus())) {
                                VerticalAppSupportService.enrichProductLocations(List.of(p), sellerRepo, vendorLocationRepo);
                                solrSearchService.indexProduct(p);
                            } else {
                                solrSearchService.deleteProduct(productId);
                            }
                        },
                        () -> solrSearchService.deleteProduct(productId)
                );
            } else if ("reindex".equals(cleanAction)) {
                solrSearchService.reindexAll();
            }
        });
    }
}
