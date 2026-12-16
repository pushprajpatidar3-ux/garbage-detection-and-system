package com.safai.security;

import com.safai.model.User;
import com.safai.store.SafaiDataStore;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Optional;

@Component
public class AuthFilter extends OncePerRequestFilter {

    public static final String ATTR_CURRENT_USER = "safaiCurrentUser";
    public static final String ATTR_AUTH_ERROR = "safaiAuthError";

    private final JwtService jwtService;
    private final SafaiDataStore store;

    public AuthFilter(JwtService jwtService, SafaiDataStore store) {
        this.jwtService = jwtService;
        this.store = store;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        String header = request.getHeader("Authorization");
        if (header != null && header.startsWith("Bearer ")) {
            String token = header.substring(7).trim();
            if (!token.isEmpty()) {
                try {
                    String userId = jwtService.extractUserId(token);
                    Optional<User> userOpt = store.findUserById(userId);
                    if (userOpt.isPresent()) {
                        request.setAttribute(ATTR_CURRENT_USER, userOpt.get());
                    } else {
                        request.setAttribute(ATTR_AUTH_ERROR, "User not found");
                    }
                } catch (Exception e) {
                    request.setAttribute(ATTR_AUTH_ERROR, "Token invalid or expired");
                }
            }
        }
        filterChain.doFilter(request, response);
    }
}
