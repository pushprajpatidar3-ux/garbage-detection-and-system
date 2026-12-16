package com.safai.security;

import com.safai.config.EnvLoader;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Date;

@Service
public class JwtService {

    private final SecretKey secretKey;

    public JwtService() {
        String secret = EnvLoader.get("JWT_SECRET", "safai_secret_key_2024_secure");
        byte[] raw = secret.getBytes(StandardCharsets.UTF_8);
        // Zero-pad to 32 bytes if shorter than 256 bits so HS256 matches standard HMAC padding
        byte[] padded = raw.length >= 32 ? raw : Arrays.copyOf(raw, 32);
        this.secretKey = Keys.hmacShaKeyFor(padded);
    }

    public String generateToken(String userId) {
        Instant now = Instant.now();
        return Jwts.builder()
                .claim("id", userId)
                .subject(userId)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(7, ChronoUnit.DAYS)))
                .signWith(secretKey)
                .compact();
    }

    public String extractUserId(String token) {
        Claims claims = Jwts.parser()
                .verifyWith(secretKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
        String id = claims.get("id", String.class);
        return (id != null && !id.isBlank()) ? id : claims.getSubject();
    }
}
