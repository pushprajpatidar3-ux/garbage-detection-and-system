package com.safai.seeder;

import com.safai.config.EnvLoader;
import com.safai.model.GeoLocation;
import com.safai.model.Report;
import com.safai.model.User;
import com.safai.model.Worker;
import com.safai.model.WorkerNotification;
import com.safai.store.SafaiDataStore;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;

import javax.imageio.ImageIO;
import java.awt.Color;
import java.awt.Font;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;

@Component
public class DataSeeder {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final SafaiDataStore store;
    private final BCryptPasswordEncoder passwordEncoder;

    public DataSeeder(SafaiDataStore store, BCryptPasswordEncoder passwordEncoder) {
        this.store = store;
        this.passwordEncoder = passwordEncoder;
    }

    @PostConstruct
    public void init() {
        ensureDemoImageExists();
        seedAdminAndCitizen();
        seedWorkers();
        seedDemoReports();
    }

    private void ensureDemoImageExists() {
        try {
            Path uploadsDir = EnvLoader.resolveWritableDir("uploads");
            Path demoImg = uploadsDir.resolve("demo1.jpg");
            if (Files.exists(demoImg) && Files.size(demoImg) > 512) {
                return;
            }
            BufferedImage img = new BufferedImage(800, 480, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = img.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            GradientPaint gp = new GradientPaint(0, 0, new Color(193, 68, 14), 800, 480, new Color(26, 74, 26));
            g.setPaint(gp);
            g.fillRect(0, 0, 800, 480);

            g.setColor(new Color(255, 255, 255, 30));
            g.fillRoundRect(40, 40, 720, 400, 32, 32);

            try {
                g.setColor(Color.WHITE);
                g.setFont(new Font("SansSerif", Font.BOLD, 38));
                g.drawString("Garbage Detection and System", 90, 210);
                g.setFont(new Font("SansSerif", Font.PLAIN, 24));
                g.drawString("Pan-India Smart Dry & Wet Waste Tracking", 135, 265);
            } catch (Throwable ignored) {
                // Keep placeholder image generation resilient on fontless minimal JREs
            }
            g.dispose();

            ImageIO.write(img, "jpg", demoImg.toFile());
            log.info("Generated demo placeholder image at {}", demoImg.toAbsolutePath());
        } catch (IOException e) {
            log.warn("Could not create demo1.jpg placeholder: {}", e.getMessage());
        }
    }

    private void seedAdminAndCitizen() {
        User existingAdmin = store.findUserByPhone("9000000000").orElse(null);
        if (existingAdmin == null) {
            User admin = new User();
            admin.setName("Garbage Detection Admin");
            admin.setPhone("9000000000");
            admin.setPassword(passwordEncoder.encode("admin123"));
            admin.setRole("admin");
            admin.setWard("India HQ");
            admin.setActive(true);
            store.saveUser(admin);
            log.info("Seeded demo admin: phone=9000000000");
        } else if ("SafAI Admin".equals(existingAdmin.getName())) {
            existingAdmin.setName("Garbage Detection Admin");
            store.saveUser(existingAdmin);
        }

        if (store.findUserByPhone("9876543210").isEmpty()) {
            User citizen = new User();
            citizen.setName("Demo Citizen");
            citizen.setPhone("9876543210");
            citizen.setPassword(passwordEncoder.encode("user123"));
            citizen.setRole("user");
            citizen.setWard("India");
            citizen.setActive(true);
            store.saveUser(citizen);
            log.info("Seeded demo citizen: phone=9876543210");
        }
    }

    private void seedWorkers() {
        record DemoWorkerSpec(String name, String phone, String ward, double lat, double lng) {}
        List<DemoWorkerSpec> specs = List.of(
                new DemoWorkerSpec("Ramesh Verma", "9111111111", "New Delhi · Connaught Place", 28.6315, 77.2167),
                new DemoWorkerSpec("Suresh Patel", "9222222222", "Mumbai · Dadar West", 19.0178, 72.8478),
                new DemoWorkerSpec("Dinesh Sharma", "9333333333", "Indore · Rajwada Ward", 22.7196, 75.8577),
                new DemoWorkerSpec("Mahesh Yadav", "9444444444", "Bengaluru · Indiranagar", 12.9784, 77.6408),
                new DemoWorkerSpec("Anil Kumar", "9555555551", "Jaipur · MI Road", 26.9124, 75.7873),
                new DemoWorkerSpec("Rajesh Das", "9555555552", "Kolkata · Salt Lake", 22.5867, 88.4171)
        );

        for (DemoWorkerSpec spec : specs) {
            User user = store.findUserByPhone(spec.phone()).orElse(null);
            if (user == null) {
                user = new User();
                user.setName(spec.name());
                user.setPhone(spec.phone());
                user.setPassword(passwordEncoder.encode("worker123"));
                user.setRole("worker");
                user.setWard(spec.ward());
                user.setActive(true);
                user = store.saveUser(user);
            }

            Worker worker = store.findWorkerById(user.getId()).orElse(null);
            if (worker == null) {
                worker = store.findWorkerByName(spec.name()).orElse(null);
            }
            if (worker == null) {
                worker = new Worker();
                worker.setId(user.getId());
                worker.setName(spec.name());
                worker.setPhone(spec.phone());
                worker.setWard(spec.ward());
                worker.setLocation(new GeoLocation(spec.lat(), spec.lng()));
                worker.setStatus("available");
                store.saveWorker(worker);
            }
        }
    }

    private void seedDemoReports() {
        if (store.countReports() > 0) {
            return;
        }

        Instant now = Instant.now();
        List<Report> seeded = new ArrayList<>();

        seeded.add(buildDemoReport(28.6315, 77.2167, "Connaught Place, Inner Circle, New Delhi",
                95, "high", "plastic", "dry", "urgent", 92,
                "Dry plastic bottles and packaging waste near metro gate.",
                "done", now.minus(30, ChronoUnit.MINUTES), now.minus(90, ChronoUnit.MINUTES)));

        seeded.add(buildDemoReport(19.0178, 72.8478, "Dadar Market Road, Mumbai, Maharashtra",
                91, "high", "organic", "wet", "urgent", 90,
                "Wet vegetable & organic market waste near street drain.",
                "done", now.minus(55, ChronoUnit.MINUTES), now.minus(135, ChronoUnit.MINUTES)));

        seeded.add(buildDemoReport(22.7196, 75.8577, "Rajwada Chowk, Indore, Madhya Pradesh",
                84, "medium", "paper", "dry", "high", 77,
                "Dry cardboard & paper litter near heritage market.",
                "done", now.minus(75, ChronoUnit.MINUTES), now.minus(150, ChronoUnit.MINUTES)));

        seeded.add(buildDemoReport(12.9784, 77.6408, "100 Feet Road, Indiranagar, Bengaluru, Karnataka",
                88, "medium", "organic", "wet", "high", 79,
                "Wet food & garden waste beside avenue footpath.",
                "done", now.minus(40, ChronoUnit.MINUTES), now.minus(100, ChronoUnit.MINUTES)));

        seeded.add(buildDemoReport(17.3850, 78.4867, "Abids Circle, Hyderabad, Telangana",
                82, "medium", "metal", "dry", "high", 76,
                "Dry scrap cans and metal litter at commercial corner.",
                "done", now.minus(25, ChronoUnit.MINUTES), now.minus(85, ChronoUnit.MINUTES)));

        Report assignedBengaluru = buildDemoReport(12.9716, 77.5946, "MG Road Metro Station, Bengaluru, Karnataka",
                89, "medium", "organic", "wet", "high", 80,
                "Wet organic waste collected outside metro plaza.",
                "assigned", null, now.minus(25, ChronoUnit.MINUTES));

        Report assignedKolkata = buildDemoReport(22.5726, 88.3639, "Sector V, Salt Lake, Kolkata, West Bengal",
                94, "high", "e-waste", "hazardous", "urgent", 100,
                "Discarded batteries and electronic waste near IT hub.",
                "assigned", null, now.minus(18, ChronoUnit.MINUTES));

        Report openJaipur = buildDemoReport(26.9124, 75.7873, "MI Road, Panch Batti, Jaipur, Rajasthan",
                86, "medium", "plastic", "dry", "high", 78,
                "Dry plastic bags and disposable cups along roadside.",
                "open", null, now.minus(10, ChronoUnit.MINUTES));

        seeded.add(assignedBengaluru);
        seeded.add(assignedKolkata);
        seeded.add(openJaipur);

        List<Report> saved = new ArrayList<>();
        for (Report r : seeded) {
            saved.add(store.saveReport(r));
        }

        Worker mahesh = store.findWorkerByName("Mahesh Yadav").orElse(null);
        Worker rajesh = store.findWorkerByName("Rajesh Das").orElse(null);

        if (mahesh != null && saved.size() > 5) {
            Report r = saved.get(5);
            r.setAssignedWorkerId(mahesh.getId());
            r.setAssignedWorker(mahesh);
            store.saveReport(r);

            mahesh.setStatus("busy");
            mahesh.setCurrentTask(r.getId());
            store.saveWorker(mahesh);

            saveInitialNotification(r, mahesh);
        }

        if (rajesh != null && saved.size() > 6) {
            Report r = saved.get(6);
            r.setAssignedWorkerId(rajesh.getId());
            r.setAssignedWorker(rajesh);
            store.saveReport(r);

            rajesh.setStatus("busy");
            rajesh.setCurrentTask(r.getId());
            store.saveWorker(rajesh);

            saveInitialNotification(r, rajesh);
        }

        if (saved.size() > 7) {
            saveInitialNotification(saved.get(7), null);
        }

        log.info("Seeded Pan-India demo reports across Delhi, Mumbai, Indore, Bengaluru, Kolkata, Hyderabad, Jaipur");
    }

    private void saveInitialNotification(Report report, Worker worker) {
        WorkerNotification n = new WorkerNotification();
        n.setWorkerId(worker != null ? worker.getId() : "ALL");
        n.setWorkerName(worker != null ? worker.getName() : "All Workers");
        n.setReportId(report.getId());
        n.setAddress(report.getLocation() != null ? report.getLocation().getAddress() : "India");
        if (report.getLocation() != null) {
            n.setLat(report.getLocation().getLat());
            n.setLng(report.getLocation().getLng());
        }
        n.setWasteType(report.getWasteType());
        n.setCategory(report.getCategory());
        n.setSeverity(report.getSeverity());
        n.setPriority(report.getPriority());
        n.setImageUrl(report.getImageUrl());
        n.setTitle("wet".equals(report.getWasteType())
                ? "New Wet Waste Alert (" + report.getPriority().toUpperCase() + ")"
                : "hazardous".equals(report.getWasteType())
                ? "Urgent E-Waste / Hazardous Alert"
                : "New Dry Waste Alert (" + report.getPriority().toUpperCase() + ")");
        n.setTitleHi("wet".equals(report.getWasteType())
                ? "नया गीला कचरा अलर्ट (" + report.getPriority().toUpperCase() + ")"
                : "hazardous".equals(report.getWasteType())
                ? "तुरंत ई-कचरा / खतरनाक अलर्ट"
                : "नया सूखा कचरा अलर्ट (" + report.getPriority().toUpperCase() + ")");
        n.setMessage("Cleanup needed at: " + n.getAddress());
        n.setMessageHi("सफाई का पता: " + n.getAddress());
        n.setRead(false);
        store.saveNotification(n);
    }

    private static Report buildDemoReport(
            double lat, double lng, String address,
            double confidence, String severity, String category, String wasteType,
            String priority, int priorityScore, String reason,
            String status, Instant completedAt, Instant createdAt
    ) {
        Report r = new Report();
        r.setImageUrl("/uploads/demo1.jpg");
        r.setLocation(new GeoLocation(lat, lng, address));
        r.setAiDetected(true);
        r.setAiConfidence(confidence);
        r.setSeverity(severity);
        r.setCategory(category);
        r.setWasteType(wasteType);
        r.setPriority(priority);
        r.setPriorityScore(priorityScore);
        r.setAiReason(reason);
        r.setStatus(status);
        if ("done".equals(status)) {
            r.setCompletionImageUrl("/uploads/demo1.jpg");
            r.setCompletedAt(completedAt);
        }
        r.setCreatedAt(createdAt);
        return r;
    }
}
