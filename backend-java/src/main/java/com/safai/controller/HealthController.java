package com.safai.controller;

import com.safai.store.SafaiDataStore;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
public class HealthController {

    private final SafaiDataStore store;

    public HealthController(SafaiDataStore store) {
        this.store = store;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("status", "ok");
        res.put("service", "Garbage Detection and System API (Java)");
        res.put("database", store.backendName());
        return res;
    }
}
