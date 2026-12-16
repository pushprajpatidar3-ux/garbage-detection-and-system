package com.safai.controller;

import com.safai.model.GeoLocation;
import com.safai.model.User;
import com.safai.model.Worker;
import com.safai.model.WorkerNotification;
import com.safai.security.ApiException;
import com.safai.security.AuthGuard;
import com.safai.store.SafaiDataStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/workers")
public class WorkerController {

    private final SafaiDataStore store;

    public WorkerController(SafaiDataStore store) {
        this.store = store;
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getWorkers() {
        List<Worker> allWorkers = store.findAllWorkers();
        Map<String, Worker> workerById = new LinkedHashMap<>();
        for (Worker w : allWorkers) {
            workerById.put(w.getId(), w);
        }

        List<Map<String, Object>> result = new ArrayList<>();
        for (User u : store.findUsersByRole("worker")) {
            Worker w = workerById.remove(u.getId());
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("_id", u.getId());
            item.put("name", u.getName());
            item.put("phone", u.getPhone());
            item.put("ward", u.getWard());
            item.put("status", w != null && w.getStatus() != null ? w.getStatus() : "available");
            item.put("location", w != null ? w.getLocation() : null);
            result.add(item);
        }

        for (Worker extra : workerById.values()) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("_id", extra.getId());
            item.put("name", extra.getName());
            item.put("phone", extra.getPhone());
            item.put("ward", extra.getWard());
            item.put("status", extra.getStatus() != null ? extra.getStatus() : "available");
            item.put("location", extra.getLocation());
            result.add(item);
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("workers", result);
        return ResponseEntity.ok(res);
    }

    @PatchMapping("/location")
    public ResponseEntity<Map<String, Object>> updateLocation(
            @RequestBody Map<String, Object> body,
            HttpServletRequest request
    ) {
        User user = AuthGuard.requireWorkerOrAdmin(request);

        Object latObj = body.get("lat");
        Object lngObj = body.get("lng");
        if (!(latObj instanceof Number latNum) || !(lngObj instanceof Number lngNum)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Valid lat/lng required");
        }

        GeoLocation newLoc = new GeoLocation(latNum.doubleValue(), lngNum.doubleValue());
        Worker updated = store.updateWorkerLocation(user.getId(), newLoc).orElse(null);
        if (updated == null) {
            Worker worker = new Worker();
            worker.setId(user.getId());
            worker.setName(user.getName());
            worker.setPhone(user.getPhone());
            worker.setWard(user.getWard() != null && !user.getWard().isBlank() ? user.getWard() : "General");
            worker.setLocation(newLoc);
            worker.setStatus("available");
            updated = store.saveWorker(worker);
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("location", updated.getLocation());
        return ResponseEntity.ok(res);
    }

    @GetMapping("/notifications")
    public ResponseEntity<Map<String, Object>> getNotifications(HttpServletRequest request) {
        User user = AuthGuard.requireWorkerOrAdmin(request);
        List<WorkerNotification> items = store.findNotificationsForWorker(user.getId());
        long unreadCount = items.stream().filter(n -> !n.isRead()).count();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("notifications", items);
        res.put("unreadCount", unreadCount);
        return ResponseEntity.ok(res);
    }

    @PatchMapping("/notifications/read")
    public ResponseEntity<Map<String, Object>> markNotificationsRead(
            @RequestBody(required = false) Map<String, Object> body,
            HttpServletRequest request
    ) {
        User user = AuthGuard.requireWorkerOrAdmin(request);
        String id = (body != null && body.get("id") != null) ? String.valueOf(body.get("id")) : null;
        store.markNotificationsRead(user.getId(), id);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        return ResponseEntity.ok(res);
    }
}
