package com.dzone.app.infra.kafka;

import java.util.UUID;

public class KafkaEventMessage {
    private String eventId;
    private String topic;
    private String targetUid;
    private String entityId;
    private String action;
    private long ts;

    public KafkaEventMessage() {
    }

    public KafkaEventMessage(String topic, String targetUid, String entityId, String action) {
        this.eventId = UUID.randomUUID().toString();
        this.topic = topic == null ? "general" : topic;
        this.targetUid = targetUid == null ? "" : targetUid;
        this.entityId = entityId == null ? "" : entityId;
        this.action = (action == null || action.isBlank()) ? "sync" : action;
        this.ts = System.currentTimeMillis();
    }

    public String getEventId() { return eventId; }
    public void setEventId(String eventId) { this.eventId = eventId; }
    public String getTopic() { return topic; }
    public void setTopic(String topic) { this.topic = topic; }
    public String getTargetUid() { return targetUid; }
    public void setTargetUid(String targetUid) { this.targetUid = targetUid; }
    public String getEntityId() { return entityId; }
    public void setEntityId(String entityId) { this.entityId = entityId; }
    public String getAction() { return action; }
    public void setAction(String action) { this.action = action; }
    public long getTs() { return ts; }
    public void setTs(long ts) { this.ts = ts; }
}
