package com.safai.controller;

import com.safai.model.GeoLocation;
import com.safai.model.Report;
import com.safai.model.User;
import com.safai.model.Worker;
import com.safai.model.WorkerNotification;
import com.safai.security.ApiException;
import com.safai.security.AuthGuard;
import com.safai.service.AiAnalysisService;
import com.safai.service.GeoService;
import com.safai.service.StorageService;
import com.safai.store.SafaiDataStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/reports")
public class ReportController {

    private final SafaiDataStore store;
    private final StorageService storageService;
    private final AiAnalysisService aiService;
    private final GeoService geoService;

    public ReportController(
            SafaiDataStore store,
            StorageService storageService,
            AiAnalysisService aiService,
            GeoService geoService
    ) {
        this.store = store;
        this.storageService = storageService;
        this.aiService = aiService;
        this.geoService = geoService;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> createReport(
            @RequestParam(value = "photo", required = false) MultipartFile photo,
            @RequestParam(value = "lat", required = false) String latStr,
            @RequestParam(value = "lng", required = false) String lngStr,
            @RequestParam(value = "address", required = false, defaultValue = "") String address,
            @RequestParam(value = "gpsManual", required = false, defaultValue = "false") boolean gpsManual,
            @RequestParam(value = "clientHint", required = false, defaultValue = "") String clientHint
    ) {
        byte[] imageBytes = storageService.validateAndReadImage(photo, "Photo is required");

        if (latStr == null || latStr.isBlank() || lngStr == null || lngStr.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Latitude and longitude are required");
        }

        double lat;
        double lng;
        try {
            lat = Double.parseDouble(latStr.trim());
            lng = Double.parseDouble(lngStr.trim());
        } catch (NumberFormatException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid latitude or longitude");
        }

        // Strict Garbage-Only check BEFORE storing file or dispatching a worker
        AiAnalysisService.DetectionAnalysis ai = aiService.analyzeReportImage(
                imageBytes, photo.getContentType(), photo.getOriginalFilename(), clientHint
        );

        Map<String, Object> aiResultMap = new LinkedHashMap<>();
        aiResultMap.put("detected", ai.detected());
        aiResultMap.put("confidence", ai.confidence());
        aiResultMap.put("severity", ai.severity());
        aiResultMap.put("category", ai.category());
        aiResultMap.put("wasteType", ai.wasteType());
        aiResultMap.put("priority", ai.priority());
        aiResultMap.put("priorityScore", ai.priorityScore());
        aiResultMap.put("reason", ai.displayReason());

        if (!ai.detected()) {
            Map<String, Object> rejectRes = new LinkedHashMap<>();
            rejectRes.put("success", false);
            rejectRes.put("notGarbage", true);
            rejectRes.put("message", "Only garbage/waste photos can be uploaded. (" + ai.reason() + ")");
            rejectRes.put("messageHi", "केवल कचरे (सूखा/गीला कचरा) की फोटो ही अपलोड की जा सकती है। (" + ai.reason() + ")");
            rejectRes.put("aiResult", aiResultMap);
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(rejectRes);
        }

        if (gpsManual && address != null && !address.isBlank()) {
            GeoLocation geocoded = geoService.forwardGeocode(address).orElse(null);
            if (geocoded != null) {
                lat = geocoded.getLat();
                lng = geocoded.getLng();
            }
        }

        String resolvedAddress = (address != null && !address.isBlank())
                ? address.trim()
                : geoService.reverseGeocode(lat, lng);

        String imageUrl = storageService.storeImage(imageBytes, photo.getOriginalFilename(), "safai/reports");
        Worker nearestWorker = geoService.findNearestAvailableWorker(store.findAvailableWorkers(), lat, lng);

        Report report = new Report();
        report.setImageUrl(imageUrl);
        report.setLocation(new GeoLocation(lat, lng, resolvedAddress));
        report.setAiDetected(ai.detected());
        report.setAiConfidence(ai.confidence());
        report.setSeverity(ai.severity());
        report.setCategory(ai.category());
        report.setWasteType(ai.wasteType());
        report.setPriority(ai.priority());
        report.setPriorityScore(ai.priorityScore());
        report.setAiReason(ai.reason());
        report.setStatus(nearestWorker != null ? "assigned" : "open");
        if (nearestWorker != null) {
            report.setAssignedWorkerId(nearestWorker.getId());
            report.setAssignedWorker(nearestWorker);
        }

        Report savedReport = store.saveReport(report);

        Map<String, Object> assignedWorkerData = null;
        if (nearestWorker != null) {
            nearestWorker.setStatus("busy");
            nearestWorker.setCurrentTask(savedReport.getId());
            store.saveWorker(nearestWorker);

            assignedWorkerData = new LinkedHashMap<>();
            assignedWorkerData.put("_id", nearestWorker.getId());
            assignedWorkerData.put("name", nearestWorker.getName());
            assignedWorkerData.put("phone", nearestWorker.getPhone());
            assignedWorkerData.put("ward", nearestWorker.getWard());
        }

        // Send direct notification with exact address to assigned Safai Karamchari (or all if all busy)
        WorkerNotification notification = buildWorkerNotification(savedReport, nearestWorker, resolvedAddress);
        store.saveNotification(notification);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("report", savedReport);
        res.put("assignedWorker", assignedWorkerData);
        res.put("resolvedAddress", resolvedAddress);
        res.put("directNotificationSent", true);
        res.put("aiResult", aiResultMap);
        return ResponseEntity.status(HttpStatus.CREATED).body(res);
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getAllReports() {
        List<Report> reports = store.findAllReportsSortedDesc();
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("reports", reports);
        return ResponseEntity.ok(res);
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getStats() {
        List<Report> all = store.findAllReportsSortedDesc();
        long totalReports = all.size();
        long resolved = all.stream().filter(ReportController::isCompleted).count();
        long pending = all.stream().filter(r -> !isCompleted(r)).count();
        long urgent = all.stream()
                .filter(r -> "urgent".equals(r.getPriority()) && !isCompleted(r))
                .count();

        List<Report> completedWithDates = all.stream()
                .filter(r -> isCompleted(r) && r.getCompletedAt() != null && r.getCreatedAt() != null)
                .toList();

        double avgResolutionTime = 0.0;
        if (!completedWithDates.isEmpty()) {
            double totalMinutes = completedWithDates.stream()
                    .mapToDouble(r -> (r.getCompletedAt().toEpochMilli() - r.getCreatedAt().toEpochMilli()) / 60000.0)
                    .sum();
            avgResolutionTime = Math.round((totalMinutes / completedWithDates.size()) * 100.0) / 100.0;
        }

        List<Map<String, Object>> categories = aggregateCategories(all);
        List<Map<String, Object>> wasteTypes = aggregateWasteTypes(all);

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalReports", totalReports);
        stats.put("resolved", resolved);
        stats.put("pending", pending);
        stats.put("urgent", urgent);
        stats.put("avgResolutionTime", avgResolutionTime);
        stats.put("categories", categories);
        stats.put("wasteTypes", wasteTypes);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("stats", stats);
        return ResponseEntity.ok(res);
    }

    @PatchMapping("/{id}/accept")
    public ResponseEntity<Map<String, Object>> acceptReport(
            @PathVariable("id") String id,
            HttpServletRequest request
    ) {
        User user = AuthGuard.requireWorkerOrAdmin(request);

        Report report = store.acceptReportAtomically(id, user.getId()).orElse(null);
        if (report == null) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "success", false,
                    "message", "This request was already accepted by another worker."
            ));
        }

        Worker worker = store.findWorkerById(user.getId()).orElse(null);
        if (worker == null) {
            worker = new Worker();
            worker.setId(user.getId());
            worker.setName(user.getName());
            worker.setPhone(user.getPhone());
            worker.setWard(user.getWard() != null && !user.getWard().isBlank() ? user.getWard() : "General");
        }
        worker.setStatus("busy");
        worker.setCurrentTask(report.getId());
        store.saveWorker(worker);

        report.setAssignedWorker(worker);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("report", report);
        return ResponseEntity.ok(res);
    }

    @PatchMapping(value = "/{id}/complete", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> completeReport(
            @PathVariable("id") String id,
            @RequestParam(value = "afterPhoto", required = false) MultipartFile afterPhoto,
            @RequestParam(value = "photo", required = false) MultipartFile photo,
            HttpServletRequest request
    ) {
        AuthGuard.requireWorkerOrAdmin(request);

        MultipartFile uploaded = (afterPhoto != null && !afterPhoto.isEmpty()) ? afterPhoto : photo;
        byte[] afterBytes = storageService.validateAndReadImage(uploaded, "Completion photo is required");

        Report report = store.findReportById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Report not found"));

        if (isCompleted(report)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Report is already marked as resolved");
        }

        byte[] beforeBytes = storageService.loadImageBytes(report.getImageUrl());
        AiAnalysisService.CleanupAnalysis aiResult = aiService.verifyCleanup(
                beforeBytes, "image/jpeg", afterBytes, uploaded.getContentType()
        );

        if (!aiResult.cleaned()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                    "success", false,
                    "message", aiResult.reason() != null && !aiResult.reason().isBlank()
                            ? aiResult.reason()
                            : "AI verification failed. Please ensure the area is clean."
            ));
        }

        String completionUrl = storageService.storeImage(afterBytes, uploaded.getOriginalFilename(), "safai/completions");
        String assignedWorkerId = report.getAssignedWorkerId();

        report.setStatus("completed");
        report.setCompletionImageUrl(completionUrl);
        report.setAfterPhoto(completionUrl);
        report.setCompletedAt(Instant.now());
        Report updatedReport = store.saveReport(report);

        if (assignedWorkerId != null) {
            store.findWorkerById(assignedWorkerId).ifPresent(worker -> {
                worker.setStatus("available");
                worker.setCurrentTask(null);
                store.saveWorker(worker);
            });
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("report", updatedReport);
        return ResponseEntity.ok(res);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteReport(
            @PathVariable("id") String id,
            HttpServletRequest request
    ) {
        AuthGuard.requireUser(request);

        Report report = store.findReportById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Report not found"));

        if (report.getAssignedWorkerId() != null) {
            store.findWorkerById(report.getAssignedWorkerId()).ifPresent(worker -> {
                if (id.equals(worker.getCurrentTask())) {
                    worker.setStatus("available");
                    worker.setCurrentTask(null);
                    store.saveWorker(worker);
                }
            });
        }

        store.deleteReportById(id);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("message", "Report deleted successfully");
        return ResponseEntity.ok(res);
    }

    private static WorkerNotification buildWorkerNotification(Report report, Worker worker, String address) {
        WorkerNotification n = new WorkerNotification();
        n.setWorkerId(worker != null ? worker.getId() : "ALL");
        n.setWorkerName(worker != null ? worker.getName() : "All Workers");
        n.setReportId(report.getId());
        n.setAddress(address);
        if (report.getLocation() != null) {
            n.setLat(report.getLocation().getLat());
            n.setLng(report.getLocation().getLng());
        }
        String wt = report.getWasteType();
        n.setWasteType(wt);
        n.setCategory(report.getCategory());
        n.setSeverity(report.getSeverity());
        n.setPriority(report.getPriority());
        n.setImageUrl(report.getImageUrl());

        String wtEn = switch (wt) {
            case "dry" -> "Dry Waste";
            case "wet" -> "Wet Waste";
            case "hazardous" -> "Hazardous / E-Waste";
            default -> "Mixed Waste";
        };
        String wtHi = switch (wt) {
            case "dry" -> "सूखा कचरा";
            case "wet" -> "गीला कचरा";
            case "hazardous" -> "खतरनाक / ई-कचरा";
            default -> "मिश्रित कचरा";
        };

        n.setTitle("New " + wtEn + " Alert (" + report.getPriority().toUpperCase() + ")");
        n.setTitleHi("नया " + wtHi + " अलर्ट (" + report.getPriority().toUpperCase() + ")");
        n.setMessage("Cleanup needed at: " + address);
        n.setMessageHi("सफाई का पता: " + address);
        n.setRead(false);
        return n;
    }

    public static boolean isCompleted(Report r) {
        return "done".equals(r.getStatus()) || "completed".equals(r.getStatus());
    }

    public static List<Map<String, Object>> aggregateCategories(List<Report> reports) {
        Map<String, Long> counts = new LinkedHashMap<>();
        for (Report r : reports) {
            String cat = (r.getCategory() != null && !r.getCategory().isBlank()) ? r.getCategory() : "mixed";
            counts.merge(cat, 1L, Long::sum);
        }
        List<Map<String, Object>> list = new ArrayList<>();
        counts.entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue(Comparator.reverseOrder()))
                .forEach(entry -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("_id", entry.getKey());
                    item.put("count", entry.getValue());
                    list.add(item);
                });
        return list;
    }

    public static List<Map<String, Object>> aggregateWasteTypes(List<Report> reports) {
        Map<String, Long> counts = new LinkedHashMap<>();
        counts.put("dry", 0L);
        counts.put("wet", 0L);
        counts.put("mixed", 0L);
        counts.put("hazardous", 0L);
        for (Report r : reports) {
            counts.merge(r.getWasteType(), 1L, Long::sum);
        }
        List<Map<String, Object>> list = new ArrayList<>();
        counts.forEach((key, value) -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("_id", key);
            item.put("count", value);
            list.add(item);
        });
        return list;
    }
}
