package com.safai.security;

import com.safai.model.User;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;

public final class AuthGuard {

    private AuthGuard() {
    }

    public static User requireUser(HttpServletRequest request) {
        Object userObj = request.getAttribute(AuthFilter.ATTR_CURRENT_USER);
        if (userObj instanceof User user) {
            return user;
        }
        Object err = request.getAttribute(AuthFilter.ATTR_AUTH_ERROR);
        String msg = err != null ? String.valueOf(err) : "Not authorized, no token";
        throw new ApiException(HttpStatus.UNAUTHORIZED, msg);
    }

    public static User requireWorkerOrAdmin(HttpServletRequest request) {
        User user = requireUser(request);
        if (!"worker".equals(user.getRole()) && !"admin".equals(user.getRole())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Worker access only");
        }
        return user;
    }

    public static User requireAdmin(HttpServletRequest request) {
        User user = requireUser(request);
        if (!"admin".equals(user.getRole())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Admin access required");
        }
        return user;
    }
}
