package com.safai.store;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.safai.config.EnvLoader;
import com.safai.model.GeoLocation;
import com.safai.model.Report;
import com.safai.model.User;
import com.safai.model.Worker;
import com.safai.model.WorkerNotification;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.nio.file.Path;
import java.util.List;
import java.util.Optional;

@Service
public class SafaiDataStore implements SafaiStore {

    private static final Logger log = LoggerFactory.getLogger(SafaiDataStore.class);
    private final SafaiStore delegate;

    public SafaiDataStore(ObjectMapper objectMapper) {
        String mongoUri = EnvLoader.get("MONGO_URI", "");
        String forceLocal = EnvLoader.get("SAFAI_LOCAL_DB", "false");

        SafaiStore chosen = null;
        if (!"true".equalsIgnoreCase(forceLocal)
                && !EnvLoader.isPlaceholderOrBlank(mongoUri,
                "mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/?appName=Cluster0")) {
            try {
                chosen = new MongoStoreAdapter(mongoUri);
                log.info("Connected to {}", chosen.backendName());
            } catch (Exception ex) {
                log.warn("MongoDB unreachable ({}). Falling back to local JSON store.", ex.getMessage());
            }
        }

        if (chosen == null) {
            Path dataDir = EnvLoader.resolveWritableDir("data");
            chosen = new LocalJsonStoreAdapter(dataDir.resolve("safai-db.json"), objectMapper);
            log.info("Using {}", chosen.backendName());
        }
        this.delegate = chosen;
    }

    @PreDestroy
    public void shutdown() {
        if (delegate instanceof AutoCloseable closeable) {
            try {
                closeable.close();
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public String backendName() {
        return delegate.backendName();
    }

    @Override
    public Optional<User> findUserByPhone(String phone) {
        return delegate.findUserByPhone(phone);
    }

    @Override
    public Optional<User> findUserById(String id) {
        return delegate.findUserById(id);
    }

    @Override
    public List<User> findUsersByRole(String role) {
        return delegate.findUsersByRole(role);
    }

    @Override
    public long countActiveWorkersInUsers() {
        return delegate.countActiveWorkersInUsers();
    }

    @Override
    public User saveUser(User user) {
        return delegate.saveUser(user);
    }

    @Override
    public void deleteUserById(String id) {
        delegate.deleteUserById(id);
    }

    @Override
    public Optional<Worker> findWorkerById(String id) {
        return delegate.findWorkerById(id);
    }

    @Override
    public Optional<Worker> findWorkerByName(String name) {
        return delegate.findWorkerByName(name);
    }

    @Override
    public List<Worker> findAllWorkers() {
        return delegate.findAllWorkers();
    }

    @Override
    public List<Worker> findAvailableWorkers() {
        return delegate.findAvailableWorkers();
    }

    @Override
    public Worker saveWorker(Worker worker) {
        return delegate.saveWorker(worker);
    }

    @Override
    public Optional<Worker> updateWorkerLocation(String workerId, GeoLocation location) {
        return delegate.updateWorkerLocation(workerId, location);
    }

    @Override
    public void deleteWorkerById(String id) {
        delegate.deleteWorkerById(id);
    }

    @Override
    public Report saveReport(Report report) {
        return delegate.saveReport(report);
    }

    @Override
    public Optional<Report> findReportById(String id) {
        return delegate.findReportById(id);
    }

    @Override
    public List<Report> findAllReportsSortedDesc() {
        return delegate.findAllReportsSortedDesc();
    }

    @Override
    public Optional<Report> acceptReportAtomically(String reportId, String workerId) {
        return delegate.acceptReportAtomically(reportId, workerId);
    }

    @Override
    public void deleteReportById(String id) {
        delegate.deleteReportById(id);
    }

    @Override
    public long countReports() {
        return delegate.countReports();
    }

    @Override
    public WorkerNotification saveNotification(WorkerNotification notification) {
        return delegate.saveNotification(notification);
    }

    @Override
    public List<WorkerNotification> findNotificationsForWorker(String workerId) {
        return delegate.findNotificationsForWorker(workerId);
    }

    @Override
    public void markNotificationsRead(String workerId, String notificationId) {
        delegate.markNotificationsRead(workerId, notificationId);
    }
}
