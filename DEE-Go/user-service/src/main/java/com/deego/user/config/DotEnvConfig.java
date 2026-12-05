package com.deego.user.config;

import io.github.cdimascio.dotenv.Dotenv;
import org.springframework.context.annotation.Configuration;

/**
 * Loads environment variables from .env file (if present) on application startup.
 * This is optional — environment variables can also be set directly on the system.
 *
 * Usage:
 *   - Development: Create a .env file in the project root with your local values
 *   - Production: Set environment variables directly (don't use .env files)
 */
@Configuration
public class DotEnvConfig {
    static {
        try {
            Dotenv dotenv = Dotenv.configure()
                .directory("./") // Load from project root
                .ignoreIfMissing() // Don't fail if .env doesn't exist
                .load();
            // Variables are automatically loaded into System.getenv()
            // Spring Boot will use them for ${VAR:default} placeholders
        } catch (Exception e) {
            // .env file not found or error loading — use system env vars instead
            System.err.println("⚠️  .env file not found or could not be loaded. Using system environment variables.");
        }
    }
}
