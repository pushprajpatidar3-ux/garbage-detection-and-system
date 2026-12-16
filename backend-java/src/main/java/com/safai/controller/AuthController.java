package com.safai.controller;

import com.safai.model.User;
import com.safai.model.Worker;
import com.safai.security.ApiException;
import com.safai.security.AuthGuard;
import com.safai.security.JwtService;
import com.safai.store.SafaiDataStore;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final SafaiDataStore store;
    private final BCryptPasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthController(
            SafaiDataStore store,
            BCryptPasswordEncoder passwordEncoder,
            JwtService jwtService
    ) {
        this.store = store;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@RequestBody Map<String, Object> body) {
        String name = str(body.get("name"));
        String password = str(body.get("password"));
        String phone = str(body.get("phone"));
        String role = str(body.get("role"));
        String ward = str(body.get("ward"));

        if (name.isEmpty() || password.isEmpty() || phone.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "All fields are required");
        }
        if (password.length() < 6) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password must be at least 6 characters");
        }
        if (!phone.matches("^\\d{10}$")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Phone must be 10 digits");
        }
        if (store.findUserByPhone(phone).isPresent()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Phone number already registered");
        }

        User user = new User();
        user.setName(name);
        user.setPhone(phone);
        user.setPassword(passwordEncoder.encode(password));
        String normalizedRole = ("worker".equalsIgnoreCase(role) || "admin".equalsIgnoreCase(role))
                ? role.toLowerCase()
                : "user";
        user.setRole(normalizedRole);
        user.setWard(ward);
        user.setActive(true);

        user = store.saveUser(user);

        if ("worker".equals(user.getRole())) {
            Worker worker = new Worker();
            worker.setId(user.getId());
            worker.setName(user.getName());
            worker.setPhone(user.getPhone());
            worker.setWard(user.getWard() != null && !user.getWard().isBlank() ? user.getWard() : "General");
            worker.setStatus("available");
            store.saveWorker(worker);
        }

        String token = jwtService.generateToken(user.getId());
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("token", token);
        res.put("user", user.toAuthUserMap());
        return ResponseEntity.status(HttpStatus.CREATED).body(res);
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody Map<String, Object> body) {
        String phone = str(body.get("phone"));
        String password = str(body.get("password"));

        if (phone.isEmpty() || password.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Phone number and password required");
        }

        User user = store.findUserByPhone(phone)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid phone number or password"));

        if (user.getPassword() == null || !passwordEncoder.matches(password, user.getPassword())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid phone number or password");
        }

        if ("worker".equals(user.getRole()) && store.findWorkerById(user.getId()).isEmpty()) {
            Worker worker = new Worker();
            worker.setId(user.getId());
            worker.setName(user.getName());
            worker.setPhone(user.getPhone());
            worker.setWard(user.getWard() != null && !user.getWard().isBlank() ? user.getWard() : "General");
            worker.setStatus("available");
            store.saveWorker(worker);
        }

        String token = jwtService.generateToken(user.getId());
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("token", token);
        res.put("user", user.toAuthUserMap());
        return ResponseEntity.ok(res);
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getMe(HttpServletRequest request) {
        User user = AuthGuard.requireUser(request);
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("user", user);
        return ResponseEntity.ok(res);
    }

    @DeleteMapping("/me")
    public ResponseEntity<Map<String, Object>> deleteMe(HttpServletRequest request) {
        User user = AuthGuard.requireUser(request);
        if ("worker".equals(user.getRole())) {
            store.deleteWorkerById(user.getId());
        }
        store.deleteUserById(user.getId());

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("message", "Account deleted successfully");
        return ResponseEntity.ok(res);
    }

    private static String str(Object obj) {
        return obj == null ? "" : String.valueOf(obj).trim();
    }
}
