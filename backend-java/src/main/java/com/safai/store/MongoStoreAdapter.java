package com.safai.store;

import com.mongodb.ConnectionString;
import com.mongodb.MongoClientSettings;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import com.mongodb.client.MongoCollection;
import com.mongodb.client.MongoDatabase;
import com.mongodb.client.model.Filters;
import com.mongodb.client.model.FindOneAndUpdateOptions;
import com.mongodb.client.model.ReturnDocument;
import com.mongodb.client.model.Sorts;
import com.mongodb.client.model.Updates;
import com.safai.model.GeoLocation;
import com.safai.model.Report;
import com.safai.model.User;
import com.safai.model.Worker;
import com.safai.model.WorkerNotification;
import org.bson.Document;
import org.bson.types.ObjectId;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;

public class MongoStoreAdapter implements SafaiStore, AutoCloseable {

    private final MongoClient client;
    private final MongoDatabase database;
    private final MongoCollection<Document> users;
    private final MongoCollection<Document> workers;
    private final MongoCollection<Document> reports;
    private final MongoCollection<Document> notifications;

    public MongoStoreAdapter(String mongoUri) {
        ConnectionString connStr = new ConnectionString(mongoUri);
        MongoClientSettings settings = MongoClientSettings.builder()
                .applyConnectionString(connStr)
                .applyToClusterSettings(b -> b.serverSelectionTimeout(3, TimeUnit.SECONDS))
                .applyToSocketSettings(b -> b.connectTimeout(3, TimeUnit.SECONDS).readTimeout(5, TimeUnit.SECONDS))
                .build();

        this.client = MongoClients.create(settings);
        String dbName = (connStr.getDatabase() != null && !connStr.getDatabase().isBlank())
                ? connStr.getDatabase()
                : "test";
        this.database = client.getDatabase(dbName);
        try {
            this.database.runCommand(new Document("ping", 1));
        } catch (Exception ex) {
            this.client.close();
            throw ex;
        }

        this.users = database.getCollection("users");
        this.workers = database.getCollection("workers");
        this.reports = database.getCollection("reports");
        this.notifications = database.getCollection("worker_notifications");
    }

    @Override
    public String backendName() {
        return "MongoDB (" + database.getName() + ")";
    }

    @Override
    public Optional<User> findUserByPhone(String phone) {
        Document doc = users.find(Filters.eq("phone", phone)).first();
        return Optional.ofNullable(toUser(doc));
    }

    @Override
    public Optional<User> findUserById(String id) {
        Document doc = users.find(idFilter(id)).first();
        return Optional.ofNullable(toUser(doc));
    }

    @Override
    public List<User> findUsersByRole(String role) {
        List<User> list = new ArrayList<>();
        for (Document doc : users.find(Filters.eq("role", role))) {
            list.add(toUser(doc));
        }
        return list;
    }

    @Override
    public long countActiveWorkersInUsers() {
        return users.countDocuments(Filters.and(Filters.eq("role", "worker"), Filters.eq("isActive", true)));
    }

    @Override
    public User saveUser(User user) {
        Instant now = Instant.now();
        if (user.getId() == null || user.getId().isBlank()) {
            user.setId(new ObjectId().toHexString());
        }
        if (user.getCreatedAt() == null) {
            user.setCreatedAt(now);
        }
        user.setUpdatedAt(now);

        Object mongoId = toMongoId(user.getId());
        Document doc = new Document("_id", mongoId)
                .append("name", user.getName())
                .append("phone", user.getPhone())
                .append("password", user.getPassword())
                .append("role", user.getRole() != null ? user.getRole() : "user")
                .append("ward", user.getWard() != null ? user.getWard() : "")
                .append("isActive", user.isActive())
                .append("createdAt", Date.from(user.getCreatedAt()))
                .append("updatedAt", Date.from(user.getUpdatedAt()));

        users.replaceOne(Filters.eq("_id", mongoId), doc, new com.mongodb.client.model.ReplaceOptions().upsert(true));
        return user;
    }

    @Override
    public void deleteUserById(String id) {
        users.deleteOne(idFilter(id));
    }

    @Override
    public Optional<Worker> findWorkerById(String id) {
        Document doc = workers.find(idFilter(id)).first();
        return Optional.ofNullable(toWorker(doc));
    }

    @Override
    public Optional<Worker> findWorkerByName(String name) {
        Document doc = workers.find(Filters.eq("name", name)).first();
        return Optional.ofNullable(toWorker(doc));
    }

    @Override
    public List<Worker> findAllWorkers() {
        List<Worker> list = new ArrayList<>();
        for (Document doc : workers.find()) {
            list.add(toWorker(doc));
        }
        return list;
    }

    @Override
    public List<Worker> findAvailableWorkers() {
        List<Worker> list = new ArrayList<>();
        for (Document doc : workers.find(Filters.eq("status", "available"))) {
            list.add(toWorker(doc));
        }
        return list;
    }

    @Override
    public Worker saveWorker(Worker worker) {
        Instant now = Instant.now();
        if (worker.getId() == null || worker.getId().isBlank()) {
            worker.setId(new ObjectId().toHexString());
        }
        if (worker.getCreatedAt() == null) {
            worker.setCreatedAt(now);
        }
        worker.setUpdatedAt(now);

        Object mongoId = toMongoId(worker.getId());
        Document locDoc = new Document();
        if (worker.getLocation() != null) {
            locDoc.append("lat", worker.getLocation().getLat())
                    .append("lng", worker.getLocation().getLng());
        } else {
            locDoc.append("lat", null).append("lng", null);
        }

        Object currentTaskId = worker.getCurrentTask() != null ? toMongoId(worker.getCurrentTask()) : null;

        Document doc = new Document("_id", mongoId)
                .append("name", worker.getName())
                .append("phone", worker.getPhone())
                .append("ward", worker.getWard() != null ? worker.getWard() : "General")
                .append("location", locDoc)
                .append("status", worker.getStatus() != null ? worker.getStatus() : "available")
                .append("currentTask", currentTaskId)
                .append("createdAt", Date.from(worker.getCreatedAt()))
                .append("updatedAt", Date.from(worker.getUpdatedAt()));

        workers.replaceOne(Filters.eq("_id", mongoId), doc, new com.mongodb.client.model.ReplaceOptions().upsert(true));
        return worker;
    }

    @Override
    public Optional<Worker> updateWorkerLocation(String workerId, GeoLocation location) {
        Document locDoc = new Document("lat", location.getLat()).append("lng", location.getLng());
        Document updated = workers.findOneAndUpdate(
                idFilter(workerId),
                Updates.combine(Updates.set("location", locDoc), Updates.set("updatedAt", new Date())),
                new FindOneAndUpdateOptions().returnDocument(ReturnDocument.AFTER)
        );
        return Optional.ofNullable(toWorker(updated));
    }

    @Override
    public void deleteWorkerById(String id) {
        workers.deleteOne(idFilter(id));
    }

    @Override
    public Report saveReport(Report report) {
        Instant now = Instant.now();
        if (report.getId() == null || report.getId().isBlank()) {
            report.setId(new ObjectId().toHexString());
        }
        if (report.getCreatedAt() == null) {
            report.setCreatedAt(now);
        }
        report.setUpdatedAt(now);

        Object mongoId = toMongoId(report.getId());
        Document locDoc = new Document();
        if (report.getLocation() != null) {
            locDoc.append("lat", report.getLocation().getLat())
                    .append("lng", report.getLocation().getLng())
                    .append("address", report.getLocation().getAddress() != null ? report.getLocation().getAddress() : "");
        }

        Object workerObjId = report.getAssignedWorkerId() != null ? toMongoId(report.getAssignedWorkerId()) : null;

        Document doc = new Document("_id", mongoId)
                .append("imageUrl", report.getImageUrl())
                .append("location", locDoc)
                .append("aiDetected", report.isAiDetected())
                .append("aiConfidence", report.getAiConfidence())
                .append("severity", report.getSeverity() != null ? report.getSeverity() : "low")
                .append("category", report.getCategory() != null ? report.getCategory() : "mixed")
                .append("wasteType", report.getWasteType())
                .append("priority", report.getPriority() != null ? report.getPriority() : "normal")
                .append("priorityScore", report.getPriorityScore())
                .append("aiReason", report.getAiReason() != null ? report.getAiReason() : "")
                .append("status", report.getStatus() != null ? report.getStatus() : "open")
                .append("assignedWorker", workerObjId)
                .append("completionImageUrl", report.getCompletionImageUrl() != null ? report.getCompletionImageUrl() : "")
                .append("afterPhoto", report.getAfterPhoto())
                .append("completedAt", report.getCompletedAt() != null ? Date.from(report.getCompletedAt()) : null)
                .append("createdAt", Date.from(report.getCreatedAt()))
                .append("updatedAt", Date.from(report.getUpdatedAt()));

        reports.replaceOne(Filters.eq("_id", mongoId), doc, new com.mongodb.client.model.ReplaceOptions().upsert(true));
        populateWorker(report);
        return report;
    }

    @Override
    public Optional<Report> findReportById(String id) {
        Document doc = reports.find(idFilter(id)).first();
        if (doc == null) {
            return Optional.empty();
        }
        Report report = toReport(doc);
        populateWorker(report);
        return Optional.of(report);
    }

    @Override
    public List<Report> findAllReportsSortedDesc() {
        Map<String, Worker> workerMap = new HashMap<>();
        for (Worker w : findAllWorkers()) {
            workerMap.put(w.getId(), w);
        }

        List<Report> list = new ArrayList<>();
        for (Document doc : reports.find().sort(Sorts.descending("createdAt"))) {
            Report report = toReport(doc);
            if (report.getAssignedWorkerId() != null) {
                report.setAssignedWorker(workerMap.get(report.getAssignedWorkerId()));
            }
            list.add(report);
        }
        return list;
    }

    @Override
    public Optional<Report> acceptReportAtomically(String reportId, String workerId) {
        Object workerMongoId = toMongoId(workerId);
        Document updated = reports.findOneAndUpdate(
                Filters.and(
                        idFilter(reportId),
                        Filters.or(
                                Filters.eq("status", "pending"),
                                Filters.eq("status", "open"),
                                Filters.eq("assignedWorker", null)
                        )
                ),
                Updates.combine(
                        Updates.set("assignedWorker", workerMongoId),
                        Updates.set("status", "accepted"),
                        Updates.set("updatedAt", new Date())
                ),
                new FindOneAndUpdateOptions().returnDocument(ReturnDocument.AFTER)
        );
        if (updated == null) {
            return Optional.empty();
        }
        Report report = toReport(updated);
        populateWorker(report);
        return Optional.of(report);
    }

    @Override
    public void deleteReportById(String id) {
        reports.deleteOne(idFilter(id));
    }

    @Override
    public long countReports() {
        return reports.countDocuments();
    }

    @Override
    public WorkerNotification saveNotification(WorkerNotification n) {
        if (n.getId() == null || n.getId().isBlank()) {
            n.setId(new ObjectId().toHexString());
        }
        if (n.getCreatedAt() == null) {
            n.setCreatedAt(Instant.now());
        }
        Object mongoId = toMongoId(n.getId());
        Document doc = new Document("_id", mongoId)
                .append("workerId", n.getWorkerId())
                .append("workerName", n.getWorkerName())
                .append("reportId", n.getReportId())
                .append("address", n.getAddress())
                .append("lat", n.getLat())
                .append("lng", n.getLng())
                .append("wasteType", n.getWasteType())
                .append("category", n.getCategory())
                .append("severity", n.getSeverity())
                .append("priority", n.getPriority())
                .append("imageUrl", n.getImageUrl())
                .append("title", n.getTitle())
                .append("titleHi", n.getTitleHi())
                .append("message", n.getMessage())
                .append("messageHi", n.getMessageHi())
                .append("read", n.isRead())
                .append("createdAt", Date.from(n.getCreatedAt()));
        notifications.replaceOne(Filters.eq("_id", mongoId), doc, new com.mongodb.client.model.ReplaceOptions().upsert(true));
        return n;
    }

    @Override
    public List<WorkerNotification> findNotificationsForWorker(String workerId) {
        List<WorkerNotification> list = new ArrayList<>();
        org.bson.conversions.Bson filter = Filters.or(
                Filters.eq("workerId", "ALL"),
                Filters.eq("workerId", workerId)
        );
        for (Document doc : notifications.find(filter).sort(Sorts.descending("createdAt"))) {
            list.add(toNotification(doc));
        }
        return list;
    }

    @Override
    public void markNotificationsRead(String workerId, String notificationId) {
        org.bson.conversions.Bson workerFilter = Filters.or(
                Filters.eq("workerId", "ALL"),
                Filters.eq("workerId", workerId)
        );
        org.bson.conversions.Bson filter = (notificationId != null && !notificationId.isBlank())
                ? Filters.and(workerFilter, idFilter(notificationId))
                : workerFilter;
        notifications.updateMany(filter, Updates.set("read", true));
    }

    @Override
    public void close() {
        client.close();
    }

    private void populateWorker(Report report) {
        if (report.getAssignedWorkerId() != null && report.getAssignedWorker() == null) {
            findWorkerById(report.getAssignedWorkerId()).ifPresent(report::setAssignedWorker);
        }
    }

    private static org.bson.conversions.Bson idFilter(String id) {
        if (id != null && ObjectId.isValid(id)) {
            return Filters.or(Filters.eq("_id", new ObjectId(id)), Filters.eq("_id", id));
        }
        return Filters.eq("_id", id);
    }

    private static Object toMongoId(String id) {
        return (id != null && ObjectId.isValid(id)) ? new ObjectId(id) : id;
    }

    private static String idToString(Object obj) {
        if (obj == null) {
            return null;
        }
        if (obj instanceof ObjectId oid) {
            return oid.toHexString();
        }
        return String.valueOf(obj);
    }

    private static Instant toInstant(Object val) {
        if (val instanceof Date d) {
            return d.toInstant();
        }
        if (val instanceof String s && !s.isBlank()) {
            try {
                return Instant.parse(s);
            } catch (Exception ignored) {
            }
        }
        return null;
    }

    private static Double toDouble(Object val) {
        if (val instanceof Number n) {
            return n.doubleValue();
        }
        return null;
    }

    private static User toUser(Document doc) {
        if (doc == null) {
            return null;
        }
        User u = new User();
        u.setId(idToString(doc.get("_id")));
        u.setName(doc.getString("name"));
        u.setPhone(doc.getString("phone"));
        u.setPassword(doc.getString("password"));
        u.setRole(doc.getString("role") != null ? doc.getString("role") : "user");
        u.setWard(doc.getString("ward") != null ? doc.getString("ward") : "");
        Boolean active = doc.getBoolean("isActive");
        u.setActive(active == null || active);
        u.setCreatedAt(toInstant(doc.get("createdAt")));
        u.setUpdatedAt(toInstant(doc.get("updatedAt")));
        return u;
    }

    private static Worker toWorker(Document doc) {
        if (doc == null) {
            return null;
        }
        Worker w = new Worker();
        w.setId(idToString(doc.get("_id")));
        w.setName(doc.getString("name"));
        w.setPhone(doc.getString("phone"));
        w.setWard(doc.getString("ward") != null ? doc.getString("ward") : "General");
        Document locDoc = doc.get("location", Document.class);
        if (locDoc != null) {
            w.setLocation(new GeoLocation(toDouble(locDoc.get("lat")), toDouble(locDoc.get("lng"))));
        }
        w.setStatus(doc.getString("status") != null ? doc.getString("status") : "available");
        w.setCurrentTask(idToString(doc.get("currentTask")));
        w.setCreatedAt(toInstant(doc.get("createdAt")));
        w.setUpdatedAt(toInstant(doc.get("updatedAt")));
        return w;
    }

    private static Report toReport(Document doc) {
        if (doc == null) {
            return null;
        }
        Report r = new Report();
        r.setId(idToString(doc.get("_id")));
        r.setImageUrl(doc.getString("imageUrl"));
        Document locDoc = doc.get("location", Document.class);
        if (locDoc != null) {
            r.setLocation(new GeoLocation(
                    toDouble(locDoc.get("lat")),
                    toDouble(locDoc.get("lng")),
                    locDoc.getString("address") != null ? locDoc.getString("address") : ""
            ));
        }
        Boolean detected = doc.getBoolean("aiDetected");
        r.setAiDetected(detected != null && detected);
        Double conf = toDouble(doc.get("aiConfidence"));
        r.setAiConfidence(conf != null ? conf : 0.0);
        r.setSeverity(doc.getString("severity") != null ? doc.getString("severity") : "low");
        String category = doc.getString("category") != null ? doc.getString("category") : "mixed";
        r.setCategory(category);
        String wt = doc.getString("wasteType");
        r.setWasteType((wt != null && !wt.isBlank()) ? wt : Report.inferWasteType(category));
        r.setPriority(doc.getString("priority") != null ? doc.getString("priority") : "normal");
        Integer pScore = doc.getInteger("priorityScore");
        r.setPriorityScore(pScore != null ? pScore : 0);
        r.setAiReason(doc.getString("aiReason") != null ? doc.getString("aiReason") : "");
        r.setStatus(doc.getString("status") != null ? doc.getString("status") : "open");
        r.setAssignedWorkerId(idToString(doc.get("assignedWorker")));
        r.setCompletionImageUrl(doc.getString("completionImageUrl") != null ? doc.getString("completionImageUrl") : "");
        r.setAfterPhoto(doc.getString("afterPhoto"));
        r.setCompletedAt(toInstant(doc.get("completedAt")));
        r.setCreatedAt(toInstant(doc.get("createdAt")));
        r.setUpdatedAt(toInstant(doc.get("updatedAt")));
        return r;
    }

    private static WorkerNotification toNotification(Document doc) {
        WorkerNotification n = new WorkerNotification();
        n.setId(idToString(doc.get("_id")));
        n.setWorkerId(doc.getString("workerId"));
        n.setWorkerName(doc.getString("workerName"));
        n.setReportId(doc.getString("reportId"));
        n.setAddress(doc.getString("address"));
        n.setLat(toDouble(doc.get("lat")));
        n.setLng(toDouble(doc.get("lng")));
        n.setWasteType(doc.getString("wasteType") != null ? doc.getString("wasteType") : "mixed");
        n.setCategory(doc.getString("category") != null ? doc.getString("category") : "mixed");
        n.setSeverity(doc.getString("severity") != null ? doc.getString("severity") : "medium");
        n.setPriority(doc.getString("priority") != null ? doc.getString("priority") : "normal");
        n.setImageUrl(doc.getString("imageUrl"));
        n.setTitle(doc.getString("title"));
        n.setTitleHi(doc.getString("titleHi"));
        n.setMessage(doc.getString("message"));
        n.setMessageHi(doc.getString("messageHi"));
        Boolean readVal = doc.getBoolean("read");
        n.setRead(readVal != null && readVal);
        n.setCreatedAt(toInstant(doc.get("createdAt")));
        return n;
    }
}
