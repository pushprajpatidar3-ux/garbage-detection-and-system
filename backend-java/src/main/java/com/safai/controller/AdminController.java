package com.safai.controller;

import com.safai.model.Report;
import com.safai.security.AuthGuard;
import com.safai.store.SafaiDataStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final SafaiDataStore store;

    public AdminController(SafaiDataStore store) {
        this.store = store;
    }

    @GetMapping("/dashboard")
    public ResponseEntity<Map<String, Object>> getDashboard(HttpServletRequest request) {
        AuthGuard.requireAdmin(request);

        List<Report> reports = store.findAllReportsSortedDesc();
        long total = reports.size();
        long completed = reports.stream().filter(ReportController::isCompleted).count();
        long open = reports.stream().filter(r -> !ReportController.isCompleted(r)).count();
        long urgent = reports.stream()
                .filter(r -> "urgent".equals(r.getPriority()) && !ReportController.isCompleted(r))
                .count();
        long workers = store.countActiveWorkersInUsers();
        List<Map<String, Object>> categoryCounts = ReportController.aggregateCategories(reports);
        List<Map<String, Object>> wasteTypeCounts = ReportController.aggregateWasteTypes(reports);

        Map<String, Object> dashboard = new LinkedHashMap<>();
        dashboard.put("total", total);
        dashboard.put("open", open);
        dashboard.put("urgent", urgent);
        dashboard.put("completed", completed);
        dashboard.put("workers", workers);
        dashboard.put("categoryCounts", categoryCounts);
        dashboard.put("wasteTypeCounts", wasteTypeCounts);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("dashboard", dashboard);
        return ResponseEntity.ok(res);
    }
}
