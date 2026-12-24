package com.dzone.app.infra.kafka;

import com.dzone.app.config.AppProperties;
import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.annotation.EnableKafka;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
@EnableKafka
@ConditionalOnProperty(name = "dzone.kafka.enabled", havingValue = "true")
public class KafkaEventConfig {

    private final AppProperties properties;

    public KafkaEventConfig(AppProperties properties) {
        this.properties = properties;
    }

    @Bean
    public NewTopic dzoneProductsTopic() {
        return TopicBuilder.name(properties.getKafka().getTopicPrefix() + ".products")
                .partitions(1)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic dzoneOrdersTopic() {
        return TopicBuilder.name(properties.getKafka().getTopicPrefix() + ".orders")
                .partitions(1)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic dzoneDeliveryTopic() {
        return TopicBuilder.name(properties.getKafka().getTopicPrefix() + ".delivery")
                .partitions(1)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic dzoneServicesTopic() {
        return TopicBuilder.name(properties.getKafka().getTopicPrefix() + ".services")
                .partitions(1)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic dzoneNotificationsTopic() {
        return TopicBuilder.name(properties.getKafka().getTopicPrefix() + ".notifications")
                .partitions(1)
                .replicas(1)
                .build();
    }

    @Bean
    public NewTopic dzoneGeneralTopic() {
        return TopicBuilder.name(properties.getKafka().getTopicPrefix() + ".general")
                .partitions(1)
                .replicas(1)
                .build();
    }
}
