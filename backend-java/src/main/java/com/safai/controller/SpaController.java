package com.safai.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Forwards React SPA client-side routes to index.html so direct URL navigation works on localhost.
 */
@Controller
public class SpaController {

    @GetMapping({
            "/",
            "/login",
            "/worker-login",
            "/map",
            "/worker",
            "/worker-dashboard",
            "/admin"
    })
    public String forwardSpaRoutes() {
        return "forward:/index.html";
    }
}
