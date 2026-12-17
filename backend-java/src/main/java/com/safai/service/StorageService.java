package com.safai.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import com.safai.config.EnvLoader;
import com.safai.security.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class StorageService {

    private static final Logger log = LoggerFactory.getLogger(StorageService.class);

    private final Cloudinary cloudinary;
    private final Path uploadsDir;
    private volatile HttpClient httpClient;

    public StorageService() {
        String cloudName = EnvLoader.get("CLOUDINARY_CLOUD_NAME", "");
        String apiKey = EnvLoader.get("CLOUDINARY_API_KEY", "");
        String apiSecret = EnvLoader.get("CLOUDINARY_API_SECRET", "");

        if (!EnvLoader.isPlaceholderOrBlank(cloudName, "your_cloud_name")
                && !EnvLoader.isPlaceholderOrBlank(apiKey, "your_api_key")
                && !EnvLoader.isPlaceholderOrBlank(apiSecret, "your_api_secret")) {
            this.cloudinary = new Cloudinary(ObjectUtils.asMap(
                    "cloud_name", cloudName,
                    "api_key", apiKey,
                    "api_secret", apiSecret,
                    "secure", true
            ));
            log.info("Cloudinary configured for cloud '{}'", cloudName);
        } else {
            this.cloudinary = null;
            log.info("Cloudinary placeholders detected; saving uploaded images locally under ./uploads/");
        }

        this.uploadsDir = EnvLoader.resolveWritableDir("uploads");
    }

    private HttpClient getHttpClient() {
        HttpClient client = this.httpClient;
        if (client == null) {
            client = HttpClient.newBuilder()
                    .connectTimeout(Duration.ofSeconds(5))
                    .build();
            this.httpClient = client;
        }
        return client;
    }

    public byte[] validateAndReadImage(MultipartFile file, String missingMessage) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, missingMessage);
        }
        String contentType = file.getContentType();
        String originalName = file.getOriginalFilename() != null
                ? file.getOriginalFilename().toLowerCase(Locale.ROOT)
                : "";
        boolean isImageMime = contentType != null && contentType.toLowerCase(Locale.ROOT).startsWith("image/");
        boolean isImageExt = originalName.endsWith(".jpg") || originalName.endsWith(".jpeg")
                || originalName.endsWith(".png") || originalName.endsWith(".webp")
                || originalName.endsWith(".gif") || originalName.endsWith(".heic")
                || originalName.endsWith(".heif") || originalName.endsWith(".avif")
                || originalName.endsWith(".bmp");

        if (!isImageMime && !isImageExt) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Only image files are allowed");
        }
        try {
            return file.getBytes();
        } catch (IOException e) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to read uploaded image");
        }
    }

    public String storeImage(byte[] bytes, String originalFilename, String folder) {
        if (cloudinary != null) {
            try {
                Map<?, ?> uploadResult = cloudinary.uploader().upload(bytes, ObjectUtils.asMap(
                        "folder", folder,
                        "resource_type", "image"
                ));
                Object secureUrl = uploadResult.get("secure_url");
                if (secureUrl != null) {
                    return secureUrl.toString();
                }
            } catch (Exception ex) {
                log.warn("Cloudinary upload failed ({}); saving locally under ./uploads/", ex.getMessage());
            }
        }

        String ext = extractExtension(originalFilename);
        String filename = UUID.randomUUID() + ext;
        try {
            Files.write(uploadsDir.resolve(filename), bytes);
            return "/uploads/" + filename;
        } catch (IOException e) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to store image locally");
        }
    }

    public byte[] loadImageBytes(String imageUrl) {
        if (imageUrl == null || imageUrl.isBlank()) {
            return new byte[0];
        }
        if (imageUrl.startsWith("/uploads/")) {
            String fileName = imageUrl.substring("/uploads/".length());
            Path target = uploadsDir.resolve(fileName).normalize();
            if (target.startsWith(uploadsDir) && Files.isRegularFile(target)) {
                try {
                    return Files.readAllBytes(target);
                } catch (IOException ignored) {
                    return new byte[0];
                }
            }
            return new byte[0];
        }

        if (imageUrl.startsWith("http://") || imageUrl.startsWith("https://")) {
            try {
                HttpRequest req = HttpRequest.newBuilder(URI.create(imageUrl))
                        .timeout(Duration.ofSeconds(10))
                        .GET()
                        .build();
                HttpResponse<byte[]> resp = getHttpClient().send(req, HttpResponse.BodyHandlers.ofByteArray());
                if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                    return resp.body();
                }
            } catch (Exception ignored) {
            }
        }
        return new byte[0];
    }

    private static String extractExtension(String filename) {
        if (filename != null) {
            String lower = filename.toLowerCase(Locale.ROOT);
            if (lower.endsWith(".png")) return ".png";
            if (lower.endsWith(".webp")) return ".webp";
            if (lower.endsWith(".gif")) return ".gif";
            if (lower.endsWith(".jpeg")) return ".jpeg";
            if (lower.endsWith(".heic")) return ".heic";
            if (lower.endsWith(".heif")) return ".heif";
            if (lower.endsWith(".avif")) return ".avif";
            if (lower.endsWith(".bmp")) return ".bmp";
        }
        return ".jpg";
    }
}
