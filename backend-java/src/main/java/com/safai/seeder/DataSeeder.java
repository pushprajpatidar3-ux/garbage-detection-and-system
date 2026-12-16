package com.safai.seeder;

import com.safai.config.EnvLoader;
import com.safai.model.GeoLocation;
import com.safai.model.Report;
import com.safai.model.User;
import com.safai.model.Worker;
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
import java.nio.file.Paths;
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
                g.drawString("Smart Waste Detection & Cleanup Tracking", 145, 265);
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
            admin.setWard("HQ");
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
            citizen.setWard("Vijay Nagar");
            citizen.setActive(true);
            store.saveUser(citizen);
            log.info("Seeded demo citizen: phone=9876543210");
        }
    }

    private void seedWorkers() {
        record DemoWorkerSpec(String name, String phone, String ward, double lat, double lng) {}
        List<DemoWorkerSpec> specs = List.of(
                new DemoWorkerSpec("Ramesh Verma", "9111111111", "Vijay Nagar", 22.7244, 75.8839),
                new DemoWorkerSpec("Suresh Patel", "9222222222", "Palasia", 22.7089, 75.8672),
                new DemoWorkerSpec("Dinesh Sharma", "9333333333", "Rajwada", 22.7196, 75.8577),
                new DemoWorkerSpec("Mahesh Yadav", "9444444444", "Scheme 54", 22.7341, 75.8673)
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

        seeded.add(buildDemoReport(22.7196, 75.8577, "Rajwada Chowk, Near Clock Tower",
                95, "high", "plastic", "urgent", 92, "Large plastic waste pile near roadside drain.",
                "done", now.minus(30, ChronoUnit.MINUTES), now.minus(90, ChronoUnit.MINUTES)));
        seeded.add(buildDemoReport(22.7244, 75.8839, "Vijay Nagar Square, Near D-Mart",
                88, "high", "mixed", "urgent", 99, "Overflowing garbage bin near commercial square.",
                "done", now.minus(60, ChronoUnit.MINUTES), now.minus(140, ChronoUnit.MINUTES)));
        seeded.add(buildDemoReport(22.7089, 75.8672, "Palasia Square, Near Curewell Hospital",
                76, "medium", "organic", "high", 73, "Organic waste scattered beside hospital lane.",
                "done", now.minus(90, ChronoUnit.MINUTES), now.minus(180, ChronoUnit.MINUTES)));
        seeded.add(buildDemoReport(22.7341, 75.8673, "Scheme 54, AB Road Near Big Bazaar",
                91, "high", "paper", "urgent", 100, "Cardboard and paper litter dumped at corner.",
                "done", now.minus(45, ChronoUnit.MINUTES), now.minus(120, ChronoUnit.MINUTES)));
        seeded.add(buildDemoReport(22.7532, 75.9012, "Bhawarkuan Square, Ring Road",
                82, "medium", "plastic", "high", 76, "Plastic bags and packaging along footpath.",
                "done", now.minus(20, ChronoUnit.MINUTES), now.minus(80, ChronoUnit.MINUTES)));

        Report assigned1 = buildDemoReport(22.6918, 75.8371, "Manglia Chowk, Near Toll Naka",
                79, "medium", "metal", "high", 75, "Scrap metal and debris near curb.",
                "assigned", null, now.minus(35, ChronoUnit.MINUTES));
        Report assigned2 = buildDemoReport(22.7421, 75.8234, "Bicholi Hapsi, Near Railway Crossing",
                94, "high", "e-waste", "urgent", 100, "Discarded electronic waste near railway crossing.",
                "assigned", null, now.minus(25, ChronoUnit.MINUTES));
        Report open1 = buildDemoReport(22.7634, 75.8821, "Rau Pithampur Road, Near Bus Stand",
                67, "medium", "mixed", "high", 69, "Mixed street litter outside bus stop.",
                "open", null, now.minus(10, ChronoUnit.MINUTES));

        seeded.add(assigned1);
        seeded.add(assigned2);
        seeded.add(open1);

        List<Report> saved = new ArrayList<>();
        for (Report r : seeded) {
            saved.add(store.saveReport(r));
        }

        Worker ramesh = store.findWorkerByName("Ramesh Verma").orElse(null);
        Worker suresh = store.findWorkerByName("Suresh Patel").orElse(null);

        if (ramesh != null && saved.size() > 5) {
            Report r = saved.get(5);
            r.setAssignedWorkerId(ramesh.getId());
            r.setAssignedWorker(ramesh);
            store.saveReport(r);

            ramesh.setStatus("busy");
            ramesh.setCurrentTask(r.getId());
            store.saveWorker(ramesh);
        }

        if (suresh != null && saved.size() > 6) {
            Report r = saved.get(6);
            r.setAssignedWorkerId(suresh.getId());
            r.setAssignedWorker(suresh);
            store.saveReport(r);

            suresh.setStatus("busy");
            suresh.setCurrentTask(r.getId());
            store.saveWorker(suresh);
        }

        log.info("Seeded 8 demo reports (5 done, 2 assigned, 1 open)");
    }

    private static Report buildDemoReport(
            double lat, double lng, String address,
            double confidence, String severity, String category,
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
