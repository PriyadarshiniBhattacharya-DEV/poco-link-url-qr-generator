package com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.controller;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.service.ClickPublishingService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.dto.QrCodeResponse;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.dto.QrGenerateRequest;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.service.QrClaimingService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.service.QrCleanUpService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.service.QrCodeGeneratorService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service.UrlShortenerService;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.security.Principal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/qr")
public class QrCodeGeneratorController {

    private static final Logger log = LoggerFactory.getLogger(QrCodeGeneratorController.class);

    private final QrCodeGeneratorService qrCodeGeneratorService;
    private final QrClaimingService qrClaimingService;
    private final QrCleanUpService qrCleanUpService;
    private final ClickPublishingService clickPublishingService;

    public QrCodeGeneratorController(
            QrCodeGeneratorService qrCodeGeneratorService,
            QrClaimingService qrClaimingService,
            QrCleanUpService qrCleanUpService,
            ClickPublishingService clickPublishingService) {
        this.qrCodeGeneratorService = qrCodeGeneratorService;
        this.qrClaimingService = qrClaimingService;
        this.qrCleanUpService = qrCleanUpService;
        this.clickPublishingService = clickPublishingService;
    }

    @PostMapping("/generate")
    public ResponseEntity<?> generateQr(
            @RequestBody(required = false) QrGenerateRequest request,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            Principal principal) {
        try {
            QrCodeResponse created = qrCodeGeneratorService.generateStandaloneQr(request, principal, guestToken);
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                    "qr", created,
                    "message", "QR code generated successfully!"
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", e.getMessage() != null && !e.getMessage().isBlank() ? e.getMessage() : "Invalid QR request."
            ));
        } catch (Exception e) {
            log.error("Failed to generate standalone QR code: {}", e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                    "message", e.getMessage() != null && !e.getMessage().isBlank() ? e.getMessage() : "Failed to generate QR code."
            ));
        }
    }

    @PostMapping("/short-url/{shortUrlId}")
    public ResponseEntity<?> generateOrGetForShortUrl(
            @PathVariable Long shortUrlId,
            Principal principal) {
        try {
            QrCodeResponse qr = qrCodeGeneratorService.generateOrGetForShortUrl(shortUrlId, principal);
            return ResponseEntity.ok(Map.of(
                    "qr", qr,
                    "message", "QR code ready for shortened URL."
            ));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                    "message", e.getMessage() != null && !e.getMessage().isBlank() ? e.getMessage() : "Forbidden."
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", e.getMessage() != null && !e.getMessage().isBlank() ? e.getMessage() : "Invalid short URL request."
            ));
        } catch (Exception e) {
            log.error("Failed to get/generate QR for shortUrlId '{}': {}", shortUrlId, e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                    "message", e.getMessage() != null && !e.getMessage().isBlank() ? e.getMessage() : "Failed to process QR code."
            ));
        }
    }

    @GetMapping("/short-url/{shortUrlId}")
    public ResponseEntity<?> getQrForShortUrl(@PathVariable Long shortUrlId) {
        try {
            QrCodeEntity qr = qrCodeGeneratorService.getQrEntityByShortUrlId(shortUrlId);
            if (isExpired(qr)) {
                return ResponseEntity.notFound().build();
            }
            return ResponseEntity.ok(Map.of("qr", qrCodeGeneratorService.toResponse(qr)));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /*@GetMapping("/{id}/scan")
    public ResponseEntity<?> scanQrById(
            @PathVariable Long id,
            HttpServletRequest request) {
        try {
            QrCodeEntity qr = qrCodeGeneratorService.getQrEntityById(id);
            return handleQrScan(qr, request);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        }
    }*/

    @GetMapping("/short-url/{shortUrlId}/scan")
    public ResponseEntity<?> scanQrByShortUrlId(
            @PathVariable Long shortUrlId,
            HttpServletRequest request) {
        try {
            QrCodeEntity qr = qrCodeGeneratorService.getQrEntityByShortUrlId(shortUrlId);
            return handleQrScan(qr, request);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/{id}/image")
    public ResponseEntity<?> getQrImage(
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean download) {
        try {
            QrCodeEntity qr = qrCodeGeneratorService.getQrEntityById(id);
            if (isExpired(qr)) {
                return ResponseEntity.notFound().build();
            }
            return pngResponse(qr, "poco-qr-" + id + ".png", download);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/short-url/{shortUrlId}/image")
    public ResponseEntity<?> getShortUrlQrImage(
            @PathVariable Long shortUrlId,
            @RequestParam(defaultValue = "false") boolean download) {
        try {
            QrCodeEntity qr = qrCodeGeneratorService.getQrEntityByShortUrlId(shortUrlId);
            if (isExpired(qr)) {
                return ResponseEntity.notFound().build();
            }
            return pngResponse(qr, "poco-link-qr-" + shortUrlId + ".png", download);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @PostMapping("/claim-guest-qrs")
    public ResponseEntity<?> claimGuestQrCodes(
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            Principal principal) {
        if (!isAuthenticated(principal)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Authentication required"));
        }
        if (guestToken == null || guestToken.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Guest token required"));
        }
        try {
            int claimedCount = qrClaimingService.claimGuestQrCodes(guestToken, principal);
            return ResponseEntity.ok(Map.of(
                    "claimedCount", claimedCount,
                    "message", "Successfully claimed " + claimedCount + " QR codes!"
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            log.error("Failed to claim guest QR codes: {}", ex.getMessage(), ex);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                    "message", ex.getMessage() != null && !ex.getMessage().isBlank() ? ex.getMessage() : "Failed to claim guest QR codes"
            ));
        }
    }

    @GetMapping("/my-qrs")
    public ResponseEntity<?> getMyQrCodes(Principal principal) {
        if (!isAuthenticated(principal)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized. Please log in."));
        }
        try {
            List<QrCodeResponse> qrs = qrClaimingService.getQrCodesForUser(principal);
            return ResponseEntity.ok(Map.of("message", "User QR codes fetched successfully.", "qrs", qrs));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to fetch user QR codes: {}", e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                    "message", e.getMessage() != null && !e.getMessage().isBlank() ? e.getMessage() : "Failed to fetch QR codes."
            ));
        }
    }

    @GetMapping("/{id}/shorturl")
    public ResponseEntity<?> getQrShortUrl(@PathVariable Long id) {
        try {
            QrCodeEntity qr = qrCodeGeneratorService.getQrEntityById(id);
            if (qr == null || isExpired(qr)) {
                return ResponseEntity.notFound().build();
            }

            String shortUrl = qrCodeGeneratorService.getQrShortUrl(qr);
            if (shortUrl == null || shortUrl.isBlank()) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                        "message", "No short URL linked to this QR code."
                ));
            }

            return ResponseEntity.ok(Map.of(
                    "message", "Short URL fetched successfully.",
                    "shortUrl", shortUrl
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                    "message", e.getMessage() != null && !e.getMessage().isBlank()
                            ? e.getMessage()
                            : "Access denied."
            ));
        } catch (Exception e) {
            log.error("Failed to fetch short URL for QR id '{}': {}", id, e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                    "message", "Failed to fetch short URL."
            ));
        }
    }

    @GetMapping("/my-recent-qrs")
    public ResponseEntity<?> getMyRecentQrCodes(Principal principal) {
        if (!isAuthenticated(principal)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized. Please log in."));
        }
        try {
            List<QrCodeResponse> qrs = qrClaimingService.getRecentQrCodesForUser(principal);
            return ResponseEntity.ok(Map.of("message", "Recent QR codes fetched successfully.", "qrs", qrs));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to fetch recent QR codes: {}", e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                    "message", e.getMessage() != null && !e.getMessage().isBlank() ? e.getMessage() : "Failed to fetch recent QR codes."
            ));
        }
    }

    @GetMapping("/guest-qrs")
    public ResponseEntity<?> getGuestQrCodes(
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken) {
        List<QrCodeResponse> qrs = qrClaimingService.getQrCodesForGuest(guestToken);
        return ResponseEntity.ok(Map.of("qrs", qrs));
    }

    @DeleteMapping("/delete-qr/{qrId}")
    public ResponseEntity<?> deleteQr(@PathVariable Long qrId, Principal principal) {
        if (!isAuthenticated(principal)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized. Please log in."));
        }
        try {
            qrCleanUpService.deleteQrById(qrId, principal.getName().trim());
            return ResponseEntity.ok(Map.of("message", "QR code deleted successfully"));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            log.error("Failed to delete QR code '{}': {}", qrId, e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                    "message", e.getMessage() != null && !e.getMessage().isBlank() ? e.getMessage() : "Failed to delete QR code."
            ));
        }
    }

    private ResponseEntity<?> handleQrScan(QrCodeEntity qr, HttpServletRequest request) {
        if (isExpired(qr)) {
            return ResponseEntity.notFound().build();
        }

        String targetUrl = qr.getTargetUrl();
        if (!UrlShortenerService.isValidUrl(targetUrl)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid QR target URL."));
        }

        String shortCode = (qr.getShortUrl() != null) ? qr.getShortUrl().getShortCode() : null;
        try {
            clickPublishingService.publishQrScan(qr.getId(), shortCode, request);
        } catch (Exception ex) {
            log.debug("Failed to publish QR scan event for qrId '{}': {}", qr.getId(), ex.getMessage());
        }

        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(targetUrl))
                .build();
    }

    private boolean isExpired(QrCodeEntity qr) {
        return qr != null && qr.getExpiresAt() != null && !qr.getExpiresAt().isAfter(LocalDateTime.now());
    }

    private boolean isAuthenticated(Principal principal) {
        return principal != null && principal.getName() != null && !principal.getName().isBlank();
    }

    private ResponseEntity<byte[]> pngResponse(QrCodeEntity qr, String filename, boolean download) {
        MediaType mediaType = MediaType.IMAGE_PNG;
        if (qr.getContentType() != null && !qr.getContentType().isBlank()) {
            try {
                mediaType = MediaType.parseMediaType(qr.getContentType().trim());
            } catch (Exception ignored) {
                mediaType = MediaType.IMAGE_PNG;
            }
        }

        ResponseEntity.BodyBuilder builder = ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.noCache());

        if (download) {
            builder.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"");
        }
        return builder.body(qr.getQrImageData());
    }
}