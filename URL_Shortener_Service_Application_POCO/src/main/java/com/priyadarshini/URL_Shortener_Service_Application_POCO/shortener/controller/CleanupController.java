package com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.controller;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.service.QrCleanUpService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service.UrlCleanUpService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;

@RestController
@RequestMapping("/internal")
public class CleanupController {

    private static final Logger log = LoggerFactory.getLogger(CleanupController.class);

    private final UrlCleanUpService urlCleanupService;
    private final QrCleanUpService qrCleanUpService;
    private final String cleanupCronToken;

    public CleanupController(
            UrlCleanUpService urlCleanupService,
            QrCleanUpService qrCleanUpService,
            @Value("${app.cleanup.cron-token:}") String cleanupCronToken) {
        this.urlCleanupService = urlCleanupService;
        this.qrCleanUpService = qrCleanUpService;
        this.cleanupCronToken = (cleanupCronToken != null) ? cleanupCronToken.trim() : "";
    }

    @PostMapping("/purge-expired")
    public ResponseEntity<?> purgeExpired(
            @RequestHeader(value = "X-Cleanup-Token", required = false) String token) {

        if (cleanupCronToken.isBlank()) {
            log.warn("Rejected /internal/purge-expired request because app.cleanup.cron-token is not configured.");
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("message", "Cleanup token is not configured."));
        }

        String suppliedToken = (token != null) ? token.trim() : "";
        if (suppliedToken.isEmpty() || !constantTimeEquals(suppliedToken, cleanupCronToken)) {
            log.warn("Unauthorized /internal/purge-expired request received.");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Unauthorized cleanup request."));
        }

        log.info("Authorized /internal/purge-expired trigger received.");

        try {
            urlCleanupService.purgeExpiredGuestUrls();
            qrCleanUpService.purgeExpiredGuestQrCodes();
            return ResponseEntity.ok(Map.of("message", "Expired guest URLs and QR codes purge completed."));
        } catch (Exception ex) {
            log.error("Error during /internal/purge-expired execution: {}", ex.getMessage(), ex);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Purge failed: " + (ex.getMessage() != null ? ex.getMessage() : "Unexpected error")));
        }
    }

    private boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8)
        );
    }
}