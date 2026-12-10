package com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.controller;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.dto.ShortUrlResponse;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service.UrlClaimingService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service.UrlCleanUpService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service.UrlShortenerService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/shortener")
public class UrlShortenerController {

    private final UrlShortenerService urlShortenerService;
    private final UrlClaimingService urlClaimingService;
    private final UrlCleanUpService urlCleanUpService;

    public UrlShortenerController(
            UrlShortenerService urlShortenerService,
            UrlClaimingService urlClaimingService,
            UrlCleanUpService urlCleanUpService) {
        this.urlShortenerService = urlShortenerService;
        this.urlClaimingService = urlClaimingService;
        this.urlCleanUpService = urlCleanUpService;
    }

    private boolean isExpired(UrlShortenerEntity url) {
        return url != null && url.getExpiresAt() != null && !url.getExpiresAt().isAfter(LocalDateTime.now());
    }

    @PostMapping("/shorten-url")
    public ResponseEntity<?> shortenUrl(
            @RequestBody(required = false) Map<String, String> requestBody,
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            Principal principal) {
        String originalUrl = (requestBody != null) ? requestBody.get("originalUrl") : null;

        if (originalUrl == null || originalUrl.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Original URL is required"));
        }

        String email = (principal != null && principal.getName() != null && !principal.getName().isBlank())
                ? principal.getName().trim()
                : null;

        try {
            ShortUrlResponse created = urlShortenerService.shortenUrlResponse(originalUrl, email, guestToken);
            return ResponseEntity.ok(Map.of(
                    "shortUrl", created.shortUrl(),
                    "data", created,
                    "message", "URL minimized successfully!"
            ));
        } catch (IllegalArgumentException e) {
            String errorMessage = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid request parameters.";
            return ResponseEntity.badRequest().body(Map.of("message", errorMessage));
        } catch (Exception e) {
            String errorMessage = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "An unexpected error occurred.";
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("message", errorMessage));
        }
    }

    @PostMapping("/claim-guest-urls")
    public ResponseEntity<?> claimGuestUrls(
            @RequestHeader(value = "X-Guest-Token", required = false) String guestToken,
            Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Authentication required"));
        }

        if (guestToken == null || guestToken.isBlank()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Guest token required"));
        }

        try {
            int claimedCount = urlClaimingService.claimGuestUrls(guestToken, principal);
            return ResponseEntity.ok(Map.of(
                    "claimedCount", claimedCount,
                    "message", "Successfully claimed " + claimedCount + " URLs!"
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("message", ex.getMessage()));
        } catch (Exception ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", ex.getMessage() != null ? ex.getMessage() : "Failed to claim guest URLs"));
        }
    }

    @GetMapping("/my-urls")
    public ResponseEntity<?> getUserUrls(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized. Please log in."));
        }

        try {
            List<ShortUrlResponse> userUrls = urlClaimingService.getUrlsForUser(principal)
                    .stream()
                    .map(urlShortenerService::toResponse)
                    .toList();
            return ResponseEntity.ok(Map.of(
                    "message", "User URLs fetched successfully.",
                    "urls", userUrls
            ));
        } catch (IllegalArgumentException e) {
            String errorMessage = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid request parameters.";
            return ResponseEntity.badRequest().body(Map.of("message", errorMessage));
        } catch (Exception e) {
            String errorMessage = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "An unexpected error occurred while fetching URLs.";
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("message", errorMessage));
        }
    }

    @GetMapping("/{id}/shorturl")
    public ResponseEntity<?> getShortUrlById(@PathVariable Long id) {
        try {
            UrlShortenerEntity url = urlShortenerService.getQrEntityById(id);
            if (url == null || isExpired(url)) {
                return ResponseEntity.notFound().build();
            }

            ShortUrlResponse dto = urlShortenerService.toResponse(url);
            if (dto == null || dto.shortUrl() == null || dto.shortUrl().isBlank()) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                        "message", "No short URL linked to this item."
                ));
            }

            return ResponseEntity.ok(Map.of(
                    "message", "Short URL fetched successfully.",
                    "shortUrl", dto.shortUrl(),
                    "data", dto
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
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of(
                    "message", "Failed to fetch short URL."
            ));
        }
    }

    @GetMapping("/my-recent-urls")
    public ResponseEntity<?> getUserRecentUrls(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized. Please log in."));
        }

        try {
            List<ShortUrlResponse> recentUrls = urlClaimingService.getRecentUrlsForUser(principal)
                    .stream()
                    .map(urlShortenerService::toResponse)
                    .toList();
            return ResponseEntity.ok(Map.of(
                    "message", "User URLs fetched successfully.",
                    "urls", recentUrls
            ));
        } catch (IllegalArgumentException e) {
            String errorMessage = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid request parameters.";
            return ResponseEntity.badRequest().body(Map.of("message", errorMessage));
        } catch (Exception e) {
            String errorMessage = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "An unexpected error occurred while fetching URLs.";
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("message", errorMessage));
        }
    }

    @DeleteMapping("/delete-url/{shortCode}")
    public ResponseEntity<?> deleteUrl(
            @PathVariable String shortCode,
            Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", "Unauthorized. Please log in."));
        }

        try {
            String email = principal.getName().trim();
            urlCleanUpService.deleteUrlByCode(shortCode, email);
            return ResponseEntity.ok(Map.of("message", "Short URL deleted successfully"));
        } catch (SecurityException e) {
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Forbidden: You do not own this URL.";
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", message));
        } catch (IllegalArgumentException e) {
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid short code or URL not found.";
            return ResponseEntity.badRequest().body(Map.of("message", message));
        } catch (Exception e) {
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "An unexpected error occurred while deleting the URL.";
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("message", message));
        }
    }
}