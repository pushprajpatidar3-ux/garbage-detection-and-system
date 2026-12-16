package com.safai.store;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.safai.model.GeoLocation;
import com.safai.model.Report;
import com.safai.model.User;
import com.safai.model.Worker;
import com.safai.model.WorkerNotification;
import org.bson.types.ObjectId;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.locks.ReentrantReadWriteLock;

/**
 * Thread-safe JSON file database used automatically when MongoDB is unavailable or offline.
 */
public class LocalJsonStoreAdapter implements SafaiStore {

    private final Path filePath;
    private final ObjectMapper mapper;
    private final ReentrantReadWriteLock lock = new ReentrantReadWriteLock();
    private DbState state = new DbState();

    public LocalJsonStoreAdapter(Path filePath, ObjectMapper baseMapper) {
        this.filePath = filePath;
        this.mapper = baseMapper.copy().enable(SerializationFeature.INDENT_OUTPUT);
        loadFromDisk();
    }

    @Override
    public String backendName() {
        return "Local JSON Store (" + filePath.toAbsolutePath().normalize() + ")";
    }

    @Override
    public Optional<User> findUserByPhone(String phone) {
        lock.readLock().lock();
        try {
            return state.users.stream()
                    .filter(u -> phone != null && phone.equals(u.phone))
                    .findFirst()
                    .map(LocalJsonStoreAdapter::toUser);
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public Optional<User> findUserById(String id) {
        lock.readLock().lock();
        try {
            return state.users.stream()
                    .filter(u -> id != null && id.equals(u.id))
                    .findFirst()
                    .map(LocalJsonStoreAdapter::toUser);
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public List<User> findUsersByRole(String role) {
        lock.readLock().lock();
        try {
            List<User> result = new ArrayList<>();
            for (StoredUser u : state.users) {
                if (role.equals(u.role)) {
                    result.add(toUser(u));
                }
            }
            return result;
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public long countActiveWorkersInUsers() {
        lock.readLock().lock();
        try {
            return state.users.stream()
                    .filter(u -> "worker".equals(u.role) && u.isActive)
                    .count();
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public User saveUser(User user) {
        lock.writeLock().lock();
        try {
            Instant now = Instant.now();
            if (user.getId() == null || user.getId().isBlank()) {
                user.setId(new ObjectId().toHexString());
            }
            if (user.getCreatedAt() == null) {
                user.setCreatedAt(now);
            }
            user.setUpdatedAt(now);

            StoredUser stored = fromUser(user);
            state.users.removeIf(u -> u.id.equals(stored.id));
            state.users.add(stored);
            persistToDisk();
            return copyUser(user);
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public void deleteUserById(String id) {
        lock.writeLock().lock();
        try {
            if (state.users.removeIf(u -> u.id.equals(id))) {
                persistToDisk();
            }
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public Optional<Worker> findWorkerById(String id) {
        lock.readLock().lock();
        try {
            return state.workers.stream()
                    .filter(w -> id != null && id.equals(w.id))
                    .findFirst()
                    .map(LocalJsonStoreAdapter::copyWorker);
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public Optional<Worker> findWorkerByName(String name) {
        lock.readLock().lock();
        try {
            return state.workers.stream()
                    .filter(w -> name != null && name.equals(w.name))
                    .findFirst()
                    .map(LocalJsonStoreAdapter::copyWorker);
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public List<Worker> findAllWorkers() {
        lock.readLock().lock();
        try {
            List<Worker> result = new ArrayList<>();
            for (StoredWorker w : state.workers) {
                result.add(copyWorker(w));
            }
            return result;
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public List<Worker> findAvailableWorkers() {
        lock.readLock().lock();
        try {
            List<Worker> result = new ArrayList<>();
            for (StoredWorker w : state.workers) {
                if ("available".equals(w.status)) {
                    result.add(copyWorker(w));
                }
            }
            return result;
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public Worker saveWorker(Worker worker) {
        lock.writeLock().lock();
        try {
            Instant now = Instant.now();
            if (worker.getId() == null || worker.getId().isBlank()) {
                worker.setId(new ObjectId().toHexString());
            }
            if (worker.getCreatedAt() == null) {
                worker.setCreatedAt(now);
            }
            worker.setUpdatedAt(now);

            StoredWorker stored = fromWorker(worker);
            state.workers.removeIf(w -> w.id.equals(stored.id));
            state.workers.add(stored);
            persistToDisk();
            return copyWorker(stored);
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public Optional<Worker> updateWorkerLocation(String workerId, GeoLocation location) {
        lock.writeLock().lock();
        try {
            for (StoredWorker w : state.workers) {
                if (w.id.equals(workerId)) {
                    w.location = new GeoLocation(location.getLat(), location.getLng());
                    w.updatedAt = Instant.now();
                    persistToDisk();
                    return Optional.of(copyWorker(w));
                }
            }
            return Optional.empty();
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public void deleteWorkerById(String id) {
        lock.writeLock().lock();
        try {
            if (state.workers.removeIf(w -> w.id.equals(id))) {
                persistToDisk();
            }
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public Report saveReport(Report report) {
        lock.writeLock().lock();
        try {
            Instant now = Instant.now();
            if (report.getId() == null || report.getId().isBlank()) {
                report.setId(new ObjectId().toHexString());
            }
            if (report.getCreatedAt() == null) {
                report.setCreatedAt(now);
            }
            report.setUpdatedAt(now);

            StoredReport stored = fromReport(report);
            state.reports.removeIf(r -> r.id.equals(stored.id));
            state.reports.add(stored);
            persistToDisk();
            return toPopulatedReport(stored);
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public Optional<Report> findReportById(String id) {
        lock.readLock().lock();
        try {
            return state.reports.stream()
                    .filter(r -> id != null && id.equals(r.id))
                    .findFirst()
                    .map(this::toPopulatedReport);
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public List<Report> findAllReportsSortedDesc() {
        lock.readLock().lock();
        try {
            Map<String, Worker> workerMap = new LinkedHashMap<>();
            for (StoredWorker w : state.workers) {
                workerMap.put(w.id, copyWorker(w));
            }
            List<StoredReport> sorted = new ArrayList<>(state.reports);
            sorted.sort(Comparator.comparing(
                    (StoredReport r) -> r.createdAt != null ? r.createdAt : Instant.EPOCH
            ).reversed());

            List<Report> result = new ArrayList<>(sorted.size());
            for (StoredReport r : sorted) {
                Report rep = toReport(r);
                if (rep.getAssignedWorkerId() != null) {
                    rep.setAssignedWorker(workerMap.get(rep.getAssignedWorkerId()));
                }
                result.add(rep);
            }
            return result;
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public Optional<Report> acceptReportAtomically(String reportId, String workerId) {
        lock.writeLock().lock();
        try {
            for (StoredReport r : state.reports) {
                if (r.id.equals(reportId)) {
                    boolean canAccept = "pending".equals(r.status)
                            || "open".equals(r.status)
                            || r.assignedWorkerId == null;
                    if (!canAccept) {
                        return Optional.empty();
                    }
                    r.assignedWorkerId = workerId;
                    r.status = "accepted";
                    r.updatedAt = Instant.now();
                    persistToDisk();
                    return Optional.of(toPopulatedReport(r));
                }
            }
            return Optional.empty();
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public void deleteReportById(String id) {
        lock.writeLock().lock();
        try {
            if (state.reports.removeIf(r -> r.id.equals(id))) {
                persistToDisk();
            }
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public long countReports() {
        lock.readLock().lock();
        try {
            return state.reports.size();
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public WorkerNotification saveNotification(WorkerNotification notification) {
        lock.writeLock().lock();
        try {
            if (notification.getId() == null || notification.getId().isBlank()) {
                notification.setId(new ObjectId().toHexString());
            }
            if (notification.getCreatedAt() == null) {
                notification.setCreatedAt(Instant.now());
            }
            state.notifications.removeIf(n -> n.getId() != null && n.getId().equals(notification.getId()));
            state.notifications.add(copyNotification(notification));
            persistToDisk();
            return copyNotification(notification);
        } finally {
            lock.writeLock().unlock();
        }
    }

    @Override
    public List<WorkerNotification> findNotificationsForWorker(String workerId) {
        lock.readLock().lock();
        try {
            List<WorkerNotification> result = new ArrayList<>();
            for (WorkerNotification n : state.notifications) {
                if ("ALL".equals(n.getWorkerId()) || (workerId != null && workerId.equals(n.getWorkerId()))) {
                    result.add(copyNotification(n));
                }
            }
            result.sort(Comparator.comparing(
                    (WorkerNotification n) -> n.getCreatedAt() != null ? n.getCreatedAt() : Instant.EPOCH
            ).reversed());
            return result;
        } finally {
            lock.readLock().unlock();
        }
    }

    @Override
    public void markNotificationsRead(String workerId, String notificationId) {
        lock.writeLock().lock();
        try {
            boolean changed = false;
            for (WorkerNotification n : state.notifications) {
                boolean matchesWorker = "ALL".equals(n.getWorkerId()) || (workerId != null && workerId.equals(n.getWorkerId()));
                boolean matchesId = (notificationId == null || notificationId.isBlank()) || notificationId.equals(n.getId());
                if (matchesWorker && matchesId && !n.isRead()) {
                    n.setRead(true);
                    changed = true;
                }
            }
            if (changed) {
                persistToDisk();
            }
        } finally {
            lock.writeLock().unlock();
        }
    }

    private Report toPopulatedReport(StoredReport sr) {
        Report r = toReport(sr);
        if (r.getAssignedWorkerId() != null) {
            state.workers.stream()
                    .filter(w -> w.id.equals(r.getAssignedWorkerId()))
                    .findFirst()
                    .map(LocalJsonStoreAdapter::copyWorker)
                    .ifPresent(r::setAssignedWorker);
        }
        return r;
    }

    private void loadFromDisk() {
        lock.writeLock().lock();
        try {
            if (Files.isRegularFile(filePath)) {
                state = mapper.readValue(filePath.toFile(), DbState.class);
                if (state == null) {
                    state = new DbState();
                }
            } else {
                Files.createDirectories(filePath.getParent());
                persistToDisk();
            }
        } catch (IOException e) {
            state = new DbState();
        } finally {
            lock.writeLock().unlock();
        }
    }

    private void persistToDisk() {
        try {
            if (filePath.getParent() != null) {
                Files.createDirectories(filePath.getParent());
            }
            mapper.writeValue(filePath.toFile(), state);
        } catch (IOException e) {
            throw new RuntimeException("Failed to persist local JSON database", e);
        }
    }

    private static User toUser(StoredUser su) {
        User u = new User();
        u.setId(su.id);
        u.setName(su.name);
        u.setPhone(su.phone);
        u.setPassword(su.password);
        u.setRole(su.role);
        u.setWard(su.ward);
        u.setActive(su.isActive);
        u.setCreatedAt(su.createdAt);
        u.setUpdatedAt(su.updatedAt);
        return u;
    }

    private static User copyUser(User src) {
        User u = new User();
        u.setId(src.getId());
        u.setName(src.getName());
        u.setPhone(src.getPhone());
        u.setPassword(src.getPassword());
        u.setRole(src.getRole());
        u.setWard(src.getWard());
        u.setActive(src.isActive());
        u.setCreatedAt(src.getCreatedAt());
        u.setUpdatedAt(src.getUpdatedAt());
        return u;
    }

    private static StoredUser fromUser(User u) {
        StoredUser su = new StoredUser();
        su.id = u.getId();
        su.name = u.getName();
        su.phone = u.getPhone();
        su.password = u.getPassword();
        su.role = u.getRole();
        su.ward = u.getWard();
        su.isActive = u.isActive();
        su.createdAt = u.getCreatedAt();
        su.updatedAt = u.getUpdatedAt();
        return su;
    }

    private static Worker copyWorker(StoredWorker sw) {
        Worker w = new Worker();
        w.setId(sw.id);
        w.setName(sw.name);
        w.setPhone(sw.phone);
        w.setWard(sw.ward);
        if (sw.location != null) {
            w.setLocation(new GeoLocation(sw.location.getLat(), sw.location.getLng()));
        }
        w.setStatus(sw.status);
        w.setCurrentTask(sw.currentTask);
        w.setCreatedAt(sw.createdAt);
        w.setUpdatedAt(sw.updatedAt);
        return w;
    }

    private static StoredWorker fromWorker(Worker w) {
        StoredWorker sw = new StoredWorker();
        sw.id = w.getId();
        sw.name = w.getName();
        sw.phone = w.getPhone();
        sw.ward = w.getWard();
        if (w.getLocation() != null) {
            sw.location = new GeoLocation(w.getLocation().getLat(), w.getLocation().getLng());
        }
        sw.status = w.getStatus();
        sw.currentTask = w.getCurrentTask();
        sw.createdAt = w.getCreatedAt();
        sw.updatedAt = w.getUpdatedAt();
        return sw;
    }

    private static Report toReport(StoredReport sr) {
        Report r = new Report();
        r.setId(sr.id);
        r.setImageUrl(sr.imageUrl);
        if (sr.location != null) {
            r.setLocation(new GeoLocation(sr.location.getLat(), sr.location.getLng(), sr.location.getAddress()));
        }
        r.setAiDetected(sr.aiDetected);
        r.setAiConfidence(sr.aiConfidence);
        r.setSeverity(sr.severity);
        r.setCategory(sr.category);
        r.setWasteType(sr.wasteType != null && !sr.wasteType.isBlank() ? sr.wasteType : Report.inferWasteType(sr.category));
        r.setPriority(sr.priority);
        r.setPriorityScore(sr.priorityScore);
        r.setAiReason(sr.aiReason);
        r.setStatus(sr.status);
        r.setAssignedWorkerId(sr.assignedWorkerId);
        r.setCompletionImageUrl(sr.completionImageUrl);
        r.setAfterPhoto(sr.afterPhoto);
        r.setCompletedAt(sr.completedAt);
        r.setCreatedAt(sr.createdAt);
        r.setUpdatedAt(sr.updatedAt);
        return r;
    }

    private static StoredReport fromReport(Report r) {
        StoredReport sr = new StoredReport();
        sr.id = r.getId();
        sr.imageUrl = r.getImageUrl();
        if (r.getLocation() != null) {
            sr.location = new GeoLocation(r.getLocation().getLat(), r.getLocation().getLng(), r.getLocation().getAddress());
        }
        sr.aiDetected = r.isAiDetected();
        sr.aiConfidence = r.getAiConfidence();
        sr.severity = r.getSeverity();
        sr.category = r.getCategory();
        sr.wasteType = r.getWasteType();
        sr.priority = r.getPriority();
        sr.priorityScore = r.getPriorityScore();
        sr.aiReason = r.getAiReason();
        sr.status = r.getStatus();
        sr.assignedWorkerId = r.getAssignedWorkerId();
        sr.completionImageUrl = r.getCompletionImageUrl();
        sr.afterPhoto = r.getAfterPhoto();
        sr.completedAt = r.getCompletedAt();
        sr.createdAt = r.getCreatedAt();
        sr.updatedAt = r.getUpdatedAt();
        return sr;
    }

    private static WorkerNotification copyNotification(WorkerNotification src) {
        WorkerNotification n = new WorkerNotification();
        n.setId(src.getId());
        n.setWorkerId(src.getWorkerId());
        n.setWorkerName(src.getWorkerName());
        n.setReportId(src.getReportId());
        n.setAddress(src.getAddress());
        n.setLat(src.getLat());
        n.setLng(src.getLng());
        n.setWasteType(src.getWasteType());
        n.setCategory(src.getCategory());
        n.setSeverity(src.getSeverity());
        n.setPriority(src.getPriority());
        n.setImageUrl(src.getImageUrl());
        n.setTitle(src.getTitle());
        n.setTitleHi(src.getTitleHi());
        n.setMessage(src.getMessage());
        n.setMessageHi(src.getMessageHi());
        n.setRead(src.isRead());
        n.setCreatedAt(src.getCreatedAt());
        return n;
    }

    public static class DbState {
        public List<StoredUser> users = new ArrayList<>();
        public List<StoredWorker> workers = new ArrayList<>();
        public List<StoredReport> reports = new ArrayList<>();
        public List<WorkerNotification> notifications = new ArrayList<>();
    }

    public static class StoredUser {
        public String id;
        public String name;
        public String phone;
        public String password;
        public String role = "user";
        public String ward = "";
        public boolean isActive = true;
        public Instant createdAt;
        public Instant updatedAt;
    }

    public static class StoredWorker {
        public String id;
        public String name;
        public String phone;
        public String ward = "General";
        public GeoLocation location;
        public String status = "available";
        public String currentTask;
        public Instant createdAt;
        public Instant updatedAt;
    }

    public static class StoredReport {
        public String id;
        public String imageUrl;
        public GeoLocation location;
        public boolean aiDetected;
        public double aiConfidence;
        public String severity = "low";
        public String category = "mixed";
        public String wasteType = "mixed";
        public String priority = "normal";
        public int priorityScore;
        public String aiReason = "";
        public String status = "open";
        public String assignedWorkerId;
        public String completionImageUrl = "";
        public String afterPhoto;
        public Instant completedAt;
        public Instant createdAt;
        public Instant updatedAt;
    }
}
