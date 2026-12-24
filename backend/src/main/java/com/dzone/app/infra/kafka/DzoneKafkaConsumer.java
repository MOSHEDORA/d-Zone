package com.dzone.app.infra.kafka;

import com.dzone.app.infra.solr.SolrSearchService;
import com.dzone.app.model.ProductEntity;
import com.dzone.app.repository.ProductRepository;
import com.dzone.app.repository.SellerStoreRepository;
import com.dzone.app.repository.VendorLocationRepository;
import com.dzone.app.service.RealtimeEventService;
import com.dzone.app.verticals.shared.VerticalAppSupportService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

@Service
@ConditionalOnProperty(name = "dzone.kafka.enabled", havingValue = "true")
public class DzoneKafkaConsumer {

    private static final Logger log = LoggerFactory.getLogger(DzoneKafkaConsumer.class);

    private final ObjectMapper mapper;
    private final RealtimeEventService sse;
    private final SolrSearchService solrSearchService;
    private final ProductRepository productRepo;
    private final SellerStoreRepository sellerRepo;
    private final VendorLocationRepository vendorLocationRepo;

    private final AtomicLong consumedCount = new AtomicLong();
    private final AtomicReference<String> lastConsumedAt = new AtomicReference<>("");

    public DzoneKafkaConsumer(
            ObjectMapper mapper,
            RealtimeEventService sse,
            SolrSearchService solrSearchService,
            ProductRepository productRepo,
            SellerStoreRepository sellerRepo,
            VendorLocationRepository vendorLocationRepo
    ) {
        this.mapper = mapper;
        this.sse = sse;
        this.solrSearchService = solrSearchService;
        this.productRepo = productRepo;
        this.sellerRepo = sellerRepo;
        this.vendorLocationRepo = vendorLocationRepo;
    }

    @KafkaListener(
            topics = {
                    "${dzone.kafka.topic-prefix:dzone.events}.products",
                    "${dzone.kafka.topic-prefix:dzone.events}.orders",
                    "${dzone.kafka.topic-prefix:dzone.events}.delivery",
                    "${dzone.kafka.topic-prefix:dzone.events}.services",
                    "${dzone.kafka.topic-prefix:dzone.events}.notifications",
                    "${dzone.kafka.topic-prefix:dzone.events}.general"
            },
            groupId = "${dzone.kafka.group-id:dzone-backend}"
    )
    public void onEvent(String rawJson) {
        try {
            KafkaEventMessage event = mapper.readValue(rawJson, KafkaEventMessage.class);
            consumedCount.incrementAndGet();
            lastConsumedAt.set(Instant.now().toString());

            // Fan out to live SSE clients
            sse.deliverLocally(event.getTopic(), event.getTargetUid());

            // Sync product index in Apache Solr when product/seller events arrive
            if ("products".equalsIgnoreCase(event.getTopic())) {
                syncSolrForProductEvent(event);
            }
        } catch (Exception ex) {
            log.warn("Kafka consumer error processing event: {}", ex.getMessage());
        }
    }

    private void syncSolrForProductEvent(KafkaEventMessage event) {
        if (!solrSearchService.isEnabled()) return;
        String action = event.getAction() == null ? "" : event.getAction().toLowerCase();
        String productId = event.getEntityId();
        if ("delete".equals(action) && productId != null && !productId.isBlank()) {
            solrSearchService.deleteProduct(productId);
        } else if ("upsert".equals(action) && productId != null && !productId.isBlank()) {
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
        } else if ("reindex".equals(action)) {
            solrSearchService.reindexAllAsync();
        }
    }

    public long getConsumedCount() {
        return consumedCount.get();
    }

    public String getLastConsumedAt() {
        return lastConsumedAt.get();
    }
}
