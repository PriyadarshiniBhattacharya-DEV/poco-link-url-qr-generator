package com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.controller;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.document.ClickEventDocument;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.service.AnalyticsService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {

    private static final Logger log = LoggerFactory.getLogger(AnalyticsController.class);

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/{shortCode}")
    public ResponseEntity<?> getAnalytics(
            @PathVariable String shortCode,
            Principal principal) {

        if (!isAuthenticated(principal)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Unauthorized. Please log in."));
        }

        if (shortCode == null || shortCode.isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Short code must not be blank."));
        }

        String normalizedCode = shortCode.trim();
        String currentUserEmail = principal.getName().trim();

        try {
            boolean isOwner = analyticsService.validateOwnership(normalizedCode, currentUserEmail);
            if (!isOwner) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(Map.of("message", "Access denied. You do not own this short link."));
            }

            List<ClickEventDocument> clickEvents = analyticsService.getClicksByShortCode(normalizedCode);

            return ResponseEntity.ok(Map.of(
                    "message", "Analytics fetched successfully.",
                    "clicks", clickEvents
            ));

        } catch (IllegalArgumentException e) {
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid request parameters.";
            return ResponseEntity.badRequest().body(Map.of("message", message));

        } catch (NoSuchElementException e) {
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Short URL or user not found.";
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("message", message));

        } catch (Exception e) {
            log.error("Failed to fetch analytics for shortCode '{}': {}", normalizedCode, e.getMessage(), e);
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "An unexpected error occurred while fetching analytics.";
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", message));
        }
    }

    @GetMapping("/qr/{qrId}")
    public ResponseEntity<?> getQrAnalytics(
            @PathVariable Long qrId,
            Principal principal) {

        if (!isAuthenticated(principal)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Unauthorized. Please log in."));
        }

        if (qrId == null) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "QR ID must not be null."));
        }

        String currentUserEmail = principal.getName().trim();

        try {
            boolean isOwner = analyticsService.validateQrOwnership(qrId, currentUserEmail);
            if (!isOwner) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(Map.of("message", "Access denied. You do not own this QR code."));
            }

            List<ClickEventDocument> scanEvents = analyticsService.getClicksByQrId(qrId);

            return ResponseEntity.ok(Map.of(
                    "message", "QR analytics fetched successfully.",
                    "clicks", scanEvents
            ));

        } catch (IllegalArgumentException e) {
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid request parameters.";
            return ResponseEntity.badRequest().body(Map.of("message", message));

        } catch (NoSuchElementException e) {
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "QR code or user not found.";
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("message", message));

        } catch (Exception e) {
            log.error("Failed to fetch QR analytics for qrId '{}': {}", qrId, e.getMessage(), e);
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "An unexpected error occurred while fetching QR analytics.";
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", message));
        }
    }

    private boolean isAuthenticated(Principal principal) {
        return principal != null && principal.getName() != null && !principal.getName().isBlank();
    }
}