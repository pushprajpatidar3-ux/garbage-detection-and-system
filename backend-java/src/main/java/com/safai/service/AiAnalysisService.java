package com.safai.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.safai.config.EnvLoader;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class AiAnalysisService {

    private static final Logger log = LoggerFactory.getLogger(AiAnalysisService.class);
    private static final Set<String> VALID_SEVERITIES = Set.of("low", "medium", "high");
    private static final Set<String> VALID_CATEGORIES = Set.of(
            "plastic", "paper", "organic", "e-waste", "metal", "mixed", "other"
    );

    private final ObjectMapper mapper;
    private volatile HttpClient httpClient;

    public AiAnalysisService(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    private HttpClient getHttpClient() {
        HttpClient client = this.httpClient;
        if (client == null) {
            client = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(10))
                    .build();
            this.httpClient = client;
        }
        return client;
    }

    public DetectionAnalysis analyzeReportImage(byte[] imageBytes, String mimeType) {
        String geminiKey = EnvLoader.get("GEMINI_KEY", "");
        String effectiveMime = (mimeType != null && !mimeType.isBlank()) ? mimeType : "image/jpeg";

        if (!EnvLoader.isPlaceholderOrBlank(geminiKey, "your_gemini_api_key_here")) {
            try {
                String prompt = """
                        Analyze this image and determine if it contains garbage,
                        waste, litter, trash, or any form of improper waste disposal.
                        Respond ONLY with a JSON object in this exact format:
                        {
                          "detected": true or false,
                          "confidence": number between 0 and 100,
                          "severity": "low" or "medium" or "high",
                          "category": "plastic" or "paper" or "organic" or "e-waste" or "metal" or "mixed" or "other",
                          "reason": "one short sentence explaining what you see"
                        }
                        Base severity on: high if large pile or hazardous, medium if moderate
                        amount, low if minor littering. Choose the dominant visible waste category.""";

                String base64 = Base64.getEncoder().encodeToString(imageBytes);
                Map<String, Object> body = Map.of(
                        "contents", List.of(
                                Map.of("parts", List.of(
                                        Map.of("text", prompt),
                                        Map.of("inlineData", Map.of("mimeType", effectiveMime, "data", base64))
                                ))
                        ),
                        "generationConfig", Map.of("responseMimeType", "application/json")
                );

                String rawJson = callGemini(geminiKey, body);
                JsonNode parsed = extractJsonNode(rawJson);
                if (parsed != null) {
                    boolean detected = parsed.path("detected").asBoolean(true);
                    double confidence = parsed.path("confidence").asDouble(88.0);
                    String severity = normalizeSeverity(parsed.path("severity").asText("medium"));
                    String category = normalizeCategory(parsed.path("category").asText("mixed"));
                    String reason = parsed.path("reason").asText("");
                    return buildResult(detected, confidence, severity, category, reason);
                }
            } catch (Exception ex) {
                log.warn("Gemini API error during report creation ({}); using simulated analysis.", ex.getMessage());
            }
        }

        // Smart simulated analysis fallback when GEMINI_KEY is absent/placeholder or unreachable
        int confidence = ThreadLocalRandom.current().nextInt(80, 100);
        String[] severities = {"low", "medium", "high"};
        String[] categories = {"plastic", "paper", "organic", "e-waste", "metal", "mixed"};
        String severity = severities[ThreadLocalRandom.current().nextInt(severities.length)];
        String category = categories[ThreadLocalRandom.current().nextInt(categories.length)];
        return buildResult(
                true,
                confidence,
                severity,
                category,
                "Simulated AI analysis: Garbage detected in the uploaded image (mocked rules)."
        );
    }

    public CleanupAnalysis verifyCleanup(byte[] beforeBytes, String beforeMime, byte[] afterBytes, String afterMime) {
        String geminiKey = EnvLoader.get("GEMINI_KEY", "");
        if (!EnvLoader.isPlaceholderOrBlank(geminiKey, "your_gemini_api_key_here")
                && beforeBytes != null && beforeBytes.length > 0) {
            try {
                String prompt = """
                        Compare these two images. First image shows garbage/waste.
                        Second image should show the same area cleaned.
                        Is the area now clean? Respond ONLY with a JSON object in this exact format:
                        {
                          "cleaned": true,
                          "confidence": 95,
                          "reason": "The garbage has been cleared and the area is clean."
                        }
                        Reply with JSON only.""";

                String b64Before = Base64.getEncoder().encodeToString(beforeBytes);
                String b64After = Base64.getEncoder().encodeToString(afterBytes);
                Map<String, Object> body = Map.of(
                        "contents", List.of(
                                Map.of("parts", List.of(
                                        Map.of("text", prompt),
                                        Map.of("inlineData", Map.of(
                                                "mimeType", beforeMime != null ? beforeMime : "image/jpeg",
                                                "data", b64Before
                                        )),
                                        Map.of("inlineData", Map.of(
                                                "mimeType", afterMime != null ? afterMime : "image/jpeg",
                                                "data", b64After
                                        ))
                                ))
                        ),
                        "generationConfig", Map.of("responseMimeType", "application/json")
                );

                String rawJson = callGemini(geminiKey, body);
                JsonNode parsed = extractJsonNode(rawJson);
                if (parsed != null) {
                    boolean cleaned = parsed.path("cleaned").asBoolean(true);
                    double confidence = parsed.path("confidence").asDouble(92.0);
                    String reason = parsed.path("reason").asText("The garbage has been cleared and the area is clean.");
                    return new CleanupAnalysis(cleaned, confidence, reason);
                }
            } catch (Exception ex) {
                log.warn("Gemini API error during cleanup verification ({}); using simulated verification.", ex.getMessage());
            }
        }

        int conf = ThreadLocalRandom.current().nextInt(85, 100);
        return new CleanupAnalysis(
                true,
                conf,
                "Simulated AI analysis: The garbage has been cleared and the area is clean (mocked rules)."
        );
    }

    public Map<String, Object> analyzeViaOpenRouterOrFallback(String imageBase64) {
        String openRouterKey = EnvLoader.get("OPENROUTER_API_KEY", "");
        if (!EnvLoader.isPlaceholderOrBlank(openRouterKey)) {
            try {
                Map<String, Object> body = Map.of(
                        "model", "google/gemma-3-4b-it",
                        "messages", List.of(Map.of(
                                "role", "user",
                                "content", List.of(
                                        Map.of("type", "image_url",
                                                "image_url", Map.of("url", "data:image/jpeg;base64," + imageBase64)),
                                        Map.of("type", "text",
                                                "text", """
                                                        Analyze this image and answer ONLY in JSON format:
                                                        {
                                                          "hasGarbage": true/false,
                                                          "garbageType": "plastic/metal/organic/mixed/none",
                                                          "severity": "low/medium/high",
                                                          "description": "brief description of what you see",
                                                          "confidence": 0-100
                                                        }

                                                        Be strict: only return true if you clearly see garbage/litter.""")
                                )
                        )),
                        "max_tokens", 300
                );

                HttpRequest req = HttpRequest.newBuilder(URI.create("https://openrouter.ai/api/v1/chat/completions"))
                        .timeout(Duration.ofSeconds(20))
                        .header("Authorization", "Bearer " + openRouterKey)
                        .header("Content-Type", "application/json")
                        .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                        .build();

                HttpResponse<String> resp = getHttpClient().send(req, HttpResponse.BodyHandlers.ofString());
                if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                    JsonNode root = mapper.readTree(resp.body());
                    String text = root.path("choices").path(0).path("message").path("content").asText("");
                    JsonNode parsed = extractJsonNode(text);
                    if (parsed != null) {
                        Map<String, Object> map = new LinkedHashMap<>();
                        map.put("hasGarbage", parsed.path("hasGarbage").asBoolean(true));
                        map.put("garbageType", parsed.path("garbageType").asText("mixed"));
                        map.put("severity", normalizeSeverity(parsed.path("severity").asText("medium")));
                        map.put("description", parsed.path("description").asText("Garbage detected in image."));
                        map.put("confidence", parsed.path("confidence").asDouble(85));
                        return map;
                    }
                }
            } catch (Exception ex) {
                log.warn("OpenRouter call failed ({}); falling back to local/Gemini analyzer.", ex.getMessage());
            }
        }

        byte[] decoded = Base64.getDecoder().decode(imageBase64);
        DetectionAnalysis analysis = analyzeReportImage(decoded, "image/jpeg");
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("hasGarbage", analysis.detected());
        map.put("garbageType", analysis.detected() ? analysis.category() : "none");
        map.put("severity", analysis.severity());
        map.put("description", analysis.reason());
        map.put("confidence", analysis.confidence());
        return map;
    }

    private String callGemini(String apiKey, Map<String, Object> payload) throws Exception {
        String url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" + apiKey;
        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofSeconds(20))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)))
                .build();

        HttpResponse<String> resp = getHttpClient().send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("Gemini HTTP " + resp.statusCode());
        }
        JsonNode root = mapper.readTree(resp.body());
        return root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
    }

    private JsonNode extractJsonNode(String text) {
        if (text == null || text.isBlank()) {
            return null;
        }
        int start = text.indexOf('{');
        int end = text.lastIndexOf('}');
        if (start < 0 || end <= start) {
            return null;
        }
        try {
            return mapper.readTree(text.substring(start, end + 1));
        } catch (Exception e) {
            return null;
        }
    }

    private static DetectionAnalysis buildResult(
            boolean detected,
            double confidence,
            String severity,
            String category,
            String rawReason
    ) {
        int sevWeight = switch (severity) {
            case "low" -> 15;
            case "high" -> 55;
            default -> 35;
        };
        int eWasteBonus = "e-waste".equals(category) ? 15 : 0;
        int priorityScore = (int) Math.min(100, Math.round((confidence * 0.5) + sevWeight + eWasteBonus));
        String priority = priorityScore >= 80 ? "urgent" : priorityScore >= 55 ? "high" : "normal";

        String reason = (rawReason != null && !rawReason.isBlank())
                ? rawReason
                : (detected
                ? "Detected garbage/trash with " + Math.round(confidence) + "% confidence."
                : "Area looks clean.");
        String displayReason = detected ? reason : "Area looks clean, no garbage detected.";

        return new DetectionAnalysis(detected, confidence, severity, category, priority, priorityScore, reason, displayReason);
    }

    private static String normalizeSeverity(String raw) {
        if (raw != null && VALID_SEVERITIES.contains(raw.toLowerCase())) {
            return raw.toLowerCase();
        }
        return "medium";
    }

    private static String normalizeCategory(String raw) {
        if (raw != null && VALID_CATEGORIES.contains(raw.toLowerCase())) {
            return raw.toLowerCase();
        }
        return "mixed";
    }

    public record DetectionAnalysis(
            boolean detected,
            double confidence,
            String severity,
            String category,
            String priority,
            int priorityScore,
            String reason,
            String displayReason
    ) {
    }

    public record CleanupAnalysis(
            boolean cleaned,
            double confidence,
            String reason
    ) {
    }
}
