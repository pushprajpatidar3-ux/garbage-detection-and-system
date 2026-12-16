package com.safai.store;

import com.safai.model.GeoLocation;
import com.safai.model.Report;
import com.safai.model.User;
import com.safai.model.Worker;
import com.safai.model.WorkerNotification;

import java.util.List;
import java.util.Optional;

public interface SafaiStore {

    String backendName();

    // Users
    Optional<User> findUserByPhone(String phone);

    Optional<User> findUserById(String id);

    List<User> findUsersByRole(String role);

    long countActiveWorkersInUsers();

    User saveUser(User user);

    void deleteUserById(String id);

    // Workers
    Optional<Worker> findWorkerById(String id);

    Optional<Worker> findWorkerByName(String name);

    List<Worker> findAllWorkers();

    List<Worker> findAvailableWorkers();

    Worker saveWorker(Worker worker);

    Optional<Worker> updateWorkerLocation(String workerId, GeoLocation location);

    void deleteWorkerById(String id);

    // Reports
    Report saveReport(Report report);

    Optional<Report> findReportById(String id);

    List<Report> findAllReportsSortedDesc();

    Optional<Report> acceptReportAtomically(String reportId, String workerId);

    void deleteReportById(String id);

    long countReports();

    // Worker Notifications
    WorkerNotification saveNotification(WorkerNotification notification);

    List<WorkerNotification> findNotificationsForWorker(String workerId);

    void markNotificationsRead(String workerId, String notificationId);
}
