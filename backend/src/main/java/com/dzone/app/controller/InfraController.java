package com.dzone.app.controller;

import com.dzone.app.infra.kafka.DzoneKafkaConsumer;
import com.dzone.app.infra.kafka.DzoneKafkaProducer;
import com.dzone.app.infra.solr.SolrSearchService;
import com.dzone.app.security.AuthHelper;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class InfraController {

    private final DzoneKafkaProducer kafkaProducer;
    private final ObjectProvider<DzoneKafkaConsumer> kafkaConsumerProvider;
    private final SolrSearchService solrSearchService;
    private final AuthHelper authHelper;

    public InfraController(
            DzoneKafkaProducer kafkaProducer,
            ObjectProvider<DzoneKafkaConsumer> kafkaConsumerProvider,
            SolrSearchService solrSearchService,
            AuthHelper authHelper
    ) {
        this.kafkaProducer = kafkaProducer;
        this.kafkaConsumerProvider = kafkaConsumerProvider;
        this.solrSearchService = solrSearchService;
        this.authHelper = authHelper;
    }

    @GetMapping("/infra/status")
    public Map<String, Object> infraStatus() {
        Map<String, Object> kafka = new LinkedHashMap<>(kafkaProducer.getStatus());
        DzoneKafkaConsumer consumer = kafkaConsumerProvider.getIfAvailable();
        kafka.put("consumerActive", consumer != null);
        kafka.put("consumedCount", consumer != null ? consumer.getConsumedCount() : 0L);
        kafka.put("lastConsumedAt", consumer != null ? consumer.getLastConsumedAt() : "");

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("kafka", kafka);
        out.put("solr", solrSearchService.getStatus());
        return out;
    }

    @GetMapping("/search/products")
    public Map<String, Object> searchProducts(
            @RequestParam(required = false, defaultValue = "") String q,
            @RequestParam(required = false, defaultValue = "") String category,
            @RequestParam(required = false, defaultValue = "") String sellerId,
            @RequestParam(required = false, defaultValue = "") String stockPincode,
            @RequestParam(required = false, defaultValue = "") String city,
            @RequestParam(required = false) Double minPrice,
            @RequestParam(required = false) Double maxPrice,
            @RequestParam(required = false, defaultValue = "60") int limit
    ) {
        return solrSearchService.searchProducts(q, category, sellerId, stockPincode, city, minPrice, maxPrice, limit);
    }

    @PostMapping("/search/reindex")
    public Map<String, Object> reindexSolr() {
        authHelper.requireAdmin();
        int count = solrSearchService.reindexAll();
        return Map.of(
                "ok", true,
                "indexedDocs", count,
                "solr", solrSearchService.getStatus()
        );
    }
}
