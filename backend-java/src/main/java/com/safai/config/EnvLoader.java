package com.safai.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;

/**
 * Loads key=value pairs from .env into JVM system properties if not already set
 * via OS environment variables or command-line -D flags.
 */
public final class EnvLoader {

    private EnvLoader() {
    }

    public static void loadDefaults() {
        List<Path> candidates = List.of(
                Paths.get(".env"),
                Paths.get("backend-java", ".env"),
                Paths.get("..", "backend", ".env"),
                Paths.get("backend", ".env")
        );

        for (Path candidate : candidates) {
            if (Files.isRegularFile(candidate)) {
                loadFile(candidate);
            }
        }
    }

    private static void loadFile(Path path) {
        try {
            List<String> lines = Files.readAllLines(path, StandardCharsets.UTF_8);
            for (String rawLine : lines) {
                String line = rawLine.trim();
                if (line.isEmpty() || line.startsWith("#")) {
                    continue;
                }
                int eqIndex = line.indexOf('=');
                if (eqIndex <= 0) {
                    continue;
                }
                String key = line.substring(0, eqIndex).trim();
                String value = line.substring(eqIndex + 1).trim();
                if ((value.startsWith("\"") && value.endsWith("\""))
                        || (value.startsWith("'") && value.endsWith("'"))) {
                    if (value.length() >= 2) {
                        value = value.substring(1, value.length() - 1);
                    }
                }
                if (System.getenv(key) == null && System.getProperty(key) == null) {
                    System.setProperty(key, value);
                }
            }
        } catch (IOException ignored) {
        }
    }

    public static String get(String key, String defaultValue) {
        String env = System.getenv(key);
        if (env != null && !env.isBlank()) {
            return env.trim();
        }
        String prop = System.getProperty(key);
        if (prop != null && !prop.isBlank()) {
            return prop.trim();
        }
        return defaultValue;
    }

    public static boolean isPlaceholderOrBlank(String value, String... placeholders) {
        if (value == null || value.isBlank()) {
            return true;
        }
        String trimmed = value.trim();
        for (String placeholder : placeholders) {
            if (trimmed.equalsIgnoreCase(placeholder)) {
                return true;
            }
        }
        return false;
    }

    public static Path resolveWritableDir(String name) {
        Path preferred = Paths.get(name).toAbsolutePath().normalize();
        if (ensureWritable(preferred)) {
            return preferred;
        }
        Path fallback = Paths.get(System.getProperty("java.io.tmpdir"), "safai-" + name).toAbsolutePath().normalize();
        ensureWritable(fallback);
        return fallback;
    }

    private static boolean ensureWritable(Path dir) {
        try {
            Files.createDirectories(dir);
            Path probe = Files.createTempFile(dir, ".write-check-", ".tmp");
            Files.deleteIfExists(probe);
            return true;
        } catch (IOException e) {
            return false;
        }
    }
}
