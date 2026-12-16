package com.safai.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

public class Report {

    @JsonProperty("_id")
    private String id;
    private String imageUrl;
    private GeoLocation location;
    private boolean aiDetected;
    private double aiConfidence;
    private String severity = "low";
    private String category = "mixed";
    private String wasteType = "mixed";
    private String priority = "normal";
    private int priorityScore;
    private String aiReason = "";
    private String status = "open";

    @JsonIgnore
    private String assignedWorkerId;

    private Worker assignedWorker;
    private String completionImageUrl = "";
    private String afterPhoto;
    private Instant completedAt;
    private Instant createdAt;
    private Instant updatedAt;

    public Report() {
    }

    public String getId() {
        return id;
    }

    public void setId(String id) {
        this.id = id;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public GeoLocation getLocation() {
        return location;
    }

    public void setLocation(GeoLocation location) {
        this.location = location;
    }

    public boolean isAiDetected() {
        return aiDetected;
    }

    public void setAiDetected(boolean aiDetected) {
        this.aiDetected = aiDetected;
    }

    public double getAiConfidence() {
        return aiConfidence;
    }

    public void setAiConfidence(double aiConfidence) {
        this.aiConfidence = aiConfidence;
    }

    public String getSeverity() {
        return severity;
    }

    public void setSeverity(String severity) {
        this.severity = severity;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public String getWasteType() {
        return (wasteType != null && !wasteType.isBlank()) ? wasteType : inferWasteType(category);
    }

    public void setWasteType(String wasteType) {
        this.wasteType = wasteType;
    }

    public static String inferWasteType(String category) {
        if (category == null) {
            return "mixed";
        }
        return switch (category.toLowerCase()) {
            case "organic" -> "wet";
            case "plastic", "paper", "metal" -> "dry";
            case "e-waste" -> "hazardous";
            default -> "mixed";
        };
    }

    public String getPriority() {
        return priority;
    }

    public void setPriority(String priority) {
        this.priority = priority;
    }

    public int getPriorityScore() {
        return priorityScore;
    }

    public void setPriorityScore(int priorityScore) {
        this.priorityScore = priorityScore;
    }

    public String getAiReason() {
        return aiReason;
    }

    public void setAiReason(String aiReason) {
        this.aiReason = aiReason;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    @JsonIgnore
    public String getAssignedWorkerId() {
        return assignedWorkerId;
    }

    @JsonIgnore
    public void setAssignedWorkerId(String assignedWorkerId) {
        this.assignedWorkerId = assignedWorkerId;
    }

    public Worker getAssignedWorker() {
        return assignedWorker;
    }

    public void setAssignedWorker(Worker assignedWorker) {
        this.assignedWorker = assignedWorker;
        if (assignedWorker != null && assignedWorker.getId() != null) {
            this.assignedWorkerId = assignedWorker.getId();
        }
    }

    public String getCompletionImageUrl() {
        return completionImageUrl;
    }

    public void setCompletionImageUrl(String completionImageUrl) {
        this.completionImageUrl = completionImageUrl;
    }

    public String getAfterPhoto() {
        return afterPhoto;
    }

    public void setAfterPhoto(String afterPhoto) {
        this.afterPhoto = afterPhoto;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(Instant completedAt) {
        this.completedAt = completedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }

    @JsonProperty("aiResult")
    public Map<String, Object> getAiResult() {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("detected", aiDetected);
        map.put("confidence", aiConfidence);
        map.put("severity", severity);
        map.put("category", category);
        map.put("wasteType", getWasteType());
        map.put("priority", priority);
        map.put("priorityScore", priorityScore);
        map.put("reason", aiReason != null ? aiReason : "");
        return map;
    }
}
