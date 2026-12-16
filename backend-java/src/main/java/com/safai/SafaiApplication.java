package com.safai;

import com.safai.config.EnvLoader;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class SafaiApplication {

    public static void main(String[] args) {
        System.setProperty("java.awt.headless", "true");
        EnvLoader.loadDefaults();
        SpringApplication.run(SafaiApplication.class, args);
    }
}
