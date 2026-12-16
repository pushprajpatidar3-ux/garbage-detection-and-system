package com.safai.controller;

import com.safai.service.AiAnalysisService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class AnalyzeGarbageController {

    private final AiAnalysisService aiService;

    public AnalyzeGarbageController(AiAnalysisService aiService) {
        this.aiService = aiService;
    }

    @PostMapping("/analyze-garbage")
    public ResponseEntity<Map<String, Object>> analyzeGarbage(@RequestBody Map<String, Object> body) {
        Object imgObj = body.get("imageBase64");
        String imageBase64 = imgObj != null ? String.valueOf(imgObj).trim() : "";
        if (imageBase64.isEmpty()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .body(Map.of("error", "Image is required"));
        }

        Map<String, Object> analysis = aiService.analyzeViaOpenRouterOrFallback(imageBase64);
        boolean hasGarbage = Boolean.TRUE.equals(analysis.get("hasGarbage"));

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        if (hasGarbage) {
            Map<String, Object> loc = new LinkedHashMap<>();
            loc.put("latitude", body.get("latitude"));
            loc.put("longitude", body.get("longitude"));

            Map<String, Object> garbageReport = new LinkedHashMap<>();
            garbageReport.put("imageUrl", "/uploads/" + System.currentTimeMillis() + ".jpg");
            garbageReport.put("location", loc);
            garbageReport.put("analysis", analysis);
            garbageReport.put("status", "pending");
            garbageReport.put("createdAt", Instant.now());

            res.put("message", "Garbage detected! Task assigned to workers.");
            res.put("garbageReport", garbageReport);
        } else {
            res.put("message", "No garbage detected in image.");
            res.put("analysis", analysis);
        }
        return ResponseEntity.ok(res);
    }
}
