package com.safai.service;

import com.safai.model.GeoLocation;
import com.safai.model.Worker;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;

@Service
public class GeoService {

    private static final double EARTH_RADIUS_KM = 6371.0;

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
}
