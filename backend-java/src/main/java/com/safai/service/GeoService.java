package com.safai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.safai.model.GeoLocation;
import com.safai.model.Worker;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

@Service
public class GeoService {

    private static final double EARTH_RADIUS_KM = 6371.0;

    private final ObjectMapper mapper;
    private volatile HttpClient httpClient;

    public GeoService(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    private HttpClient getHttpClient() {
        HttpClient client = this.httpClient;
        if (client == null) {
            client = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(4))
                    .build();
            this.httpClient = client;
        }
        return client;
    }

    public double distanceKm(double lat1, double lng1, double lat2, double lng2) {
        double p = Math.PI / 180.0;
        double dLat = (lat2 - lat1) * p;
        double dLng = (lng2 - lng1) * p;
        double a = Math.pow(Math.sin(dLat / 2.0), 2)
                + Math.cos(lat1 * p) * Math.cos(lat2 * p) * Math.pow(Math.sin(dLng / 2.0), 2);
        return EARTH_RADIUS_KM * 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));
    }

    public Worker findNearestAvailableWorker(List<Worker> availableWorkers, double lat, double lng) {
        if (availableWorkers == null || availableWorkers.isEmpty()) {
            return null;
        }
        return availableWorkers.stream()
                .min(Comparator.comparingDouble(w -> {
                    GeoLocation loc = w.getLocation();
                    if (loc == null || loc.getLat() == null || loc.getLng() == null) {
                        return Double.POSITIVE_INFINITY;
                    }
                    return distanceKm(lat, lng, loc.getLat(), loc.getLng());
                }))
                .orElse(null);
    }

    public String reverseGeocode(double lat, double lng) {
        try {
            String url = String.format(
                    Locale.US,
                    "https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=%.6f&lon=%.6f&zoom=18&addressdetails=1&accept-language=en",
                    lat, lng
            );
            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(4))
                    .header("User-Agent", "GarbageDetectionAndSystem/1.0")
                    .GET()
                    .build();

            HttpResponse<String> resp = getHttpClient().send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                JsonNode root = mapper.readTree(resp.body());
                JsonNode addr = root.path("address");
                if (!addr.isMissingNode() && addr.isObject()) {
                    List<String> parts = new ArrayList<>();
                    addFirstPresent(addr, parts, "road", "pedestrian", "neighbourhood", "suburb", "village");
                    addFirstPresent(addr, parts, "city_district", "suburb", "town", "city", "county");
                    addFirstPresent(addr, parts, "state");
                    addFirstPresent(addr, parts, "postcode");
                    if (!parts.isEmpty()) {
                        return String.join(", ", parts);
                    }
                }
                String displayName = root.path("display_name").asText("");
                if (!displayName.isBlank()) {
                    return displayName;
                }
            }
        } catch (Exception ignored) {
        }
        return String.format(Locale.US, "GPS %.4f°N, %.4f°E (India)", lat, lng);
    }

    public Optional<GeoLocation> forwardGeocode(String address) {
        if (address == null || address.isBlank()) {
            return Optional.empty();
        }
        try {
            String q = URLEncoder.encode(address.trim(), StandardCharsets.UTF_8);
            String url = "https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=1&q=" + q;
            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(4))
                    .header("User-Agent", "GarbageDetectionAndSystem/1.0")
                    .GET()
                    .build();

            HttpResponse<String> resp = getHttpClient().send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                JsonNode arr = mapper.readTree(resp.body());
                if (arr.isArray() && !arr.isEmpty()) {
                    JsonNode first = arr.get(0);
                    double lat = Double.parseDouble(first.path("lat").asText("0"));
                    double lng = Double.parseDouble(first.path("lon").asText("0"));
                    if (lat != 0.0 || lng != 0.0) {
                        return Optional.of(new GeoLocation(lat, lng, address.trim()));
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return Optional.empty();
    }

    private static void addFirstPresent(JsonNode addr, List<String> parts, String... keys) {
        for (String key : keys) {
            String val = addr.path(key).asText("").trim();
            if (!val.isBlank() && !parts.contains(val)) {
                parts.add(val);
                return;
            }
        }
    }
}
