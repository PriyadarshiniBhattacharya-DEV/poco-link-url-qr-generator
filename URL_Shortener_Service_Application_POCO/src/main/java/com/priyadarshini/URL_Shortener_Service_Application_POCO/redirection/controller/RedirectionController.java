package com.priyadarshini.URL_Shortener_Service_Application_POCO.redirection.controller;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.service.ClickPublishingService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.repository.QrCodeGeneratorRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.redirection.service.RateLimiterService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.redirection.service.RedirectionService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.repository.UrlShortenerRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service.UrlShortenerService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.jspecify.annotations.NonNull;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.NoSuchElementException;
import java.util.Optional;

@RestController
public class RedirectionController {

    private static final Logger log = LoggerFactory.getLogger(RedirectionController.class);

    private final RedirectionService redirectionService;
    private final RateLimiterService rateLimiterService;
    private final ClickPublishingService clickPublishingService;
    private final UrlShortenerRepo urlShortenerRepo;
    private final QrCodeGeneratorRepo qrCodeGeneratorRepo;

    public RedirectionController(
            RedirectionService redirectionService,
            RateLimiterService rateLimiterService,
            ClickPublishingService clickPublishingService,
            UrlShortenerRepo urlShortenerRepo,
            QrCodeGeneratorRepo qrCodeGeneratorRepo) {
        this.redirectionService = redirectionService;
        this.rateLimiterService = rateLimiterService;
        this.clickPublishingService = clickPublishingService;
        this.urlShortenerRepo = urlShortenerRepo;
        this.qrCodeGeneratorRepo = qrCodeGeneratorRepo;
    }

    @GetMapping("/{shortCode}")
    public void redirectUrl(
            @PathVariable String shortCode,
            HttpServletRequest request,
            HttpServletResponse response) throws IOException {
        if (!checkRateLimit(request, response)) {
            return;
        }

        try {
            String originalUrl = redirectionService.resolveOriginalUrl(shortCode);

            if (!UrlShortenerService.isValidUrl(originalUrl)) {
                sendErrorSafely(
                        response,
                        HttpStatus.BAD_REQUEST.value(),
                        "Resolved destination URL is invalid."
                );
                return;
            }

            try {
                clickPublishingService.publishClick(shortCode, request);
            } catch (Exception ex) {
                log.debug("Click publishing failed for shortCode '{}': {}", shortCode, ex.getMessage());
            }

            if (!response.isCommitted()) {
                response.sendRedirect(originalUrl);
            }
        } catch (IllegalArgumentException e) {
            String msg = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid short code.";
            sendErrorSafely(response, HttpStatus.BAD_REQUEST.value(), msg);
        } catch (NoSuchElementException e) {
            String msg = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Short URL not found or expired.";
            sendErrorSafely(response, HttpStatus.NOT_FOUND.value(), msg);
        } catch (Exception e) {
            log.error("Unexpected redirect error for shortCode '{}': {}", shortCode, e.getMessage(), e);
            sendErrorSafely(
                    response,
                    HttpStatus.INTERNAL_SERVER_ERROR.value(),
                    "An unexpected error occurred while processing the redirect."
            );
        }
    }

    @GetMapping("/api/qr/{qrId}/scan")
    public void scanQr(
            @PathVariable Long qrId,
            HttpServletRequest request,
            HttpServletResponse response) throws IOException {
        if (!checkRateLimit(request, response)) {
            return;
        }

        try {
            if (qrId == null) {
                sendErrorSafely(response, HttpStatus.BAD_REQUEST.value(), "QR ID must not be null.");
                return;
            }

            QrCodeEntity qr = qrCodeGeneratorRepo.findById(qrId)
                    .orElseThrow(() -> new NoSuchElementException("QR code not found with id: " + qrId));

            LocalDateTime now = LocalDateTime.now();
            if (qr.getExpiresAt() != null && qr.getExpiresAt().isBefore(now)) {
                sendErrorSafely(response, HttpStatus.GONE.value(), "This QR code has expired.");
                return;
            }

            String targetUrl = qr.getTargetUrl();
            if (!UrlShortenerService.isValidUrl(targetUrl)) {
                sendErrorSafely(response, HttpStatus.BAD_REQUEST.value(), "Resolved QR target URL is invalid.");
                return;
            }

            String linkedShortCode = resolveLinkedShortCode(qr);
            try {
                clickPublishingService.publishQrScan(qr.getId(), linkedShortCode, request);
            } catch (Exception ex) {
                log.debug("QR scan publishing failed for qrId '{}': {}", qrId, ex.getMessage());
            }

            if (!response.isCommitted()) {
                response.sendRedirect(targetUrl);
            }
        } catch (IllegalArgumentException e) {
            String msg = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid QR code request.";
            sendErrorSafely(response, HttpStatus.BAD_REQUEST.value(), msg);
        } catch (NoSuchElementException e) {
            String msg = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "QR code not found.";
            sendErrorSafely(response, HttpStatus.NOT_FOUND.value(), msg);
        } catch (Exception e) {
            log.error("Unexpected QR scan error for qrId '{}': {}", qrId, e.getMessage(), e);
            sendErrorSafely(
                    response,
                    HttpStatus.INTERNAL_SERVER_ERROR.value(),
                    "An unexpected error occurred while processing the QR scan."
            );
        }
    }

    private boolean checkRateLimit(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String clientIp = getClientIp(request);
        if (!rateLimiterService.isAllowed(clientIp)) {
            sendErrorSafely(
                    response,
                    HttpStatus.TOO_MANY_REQUESTS.value(),
                    "Rate limit exceeded. You are clicking too fast, please try again in a minute."
            );
            return false;
        }
        return true;
    }

    private String resolveLinkedShortCode(QrCodeEntity qr) {
        if (qr.getShortUrl() != null && qr.getShortUrl().getShortCode() != null && !qr.getShortUrl().getShortCode().isBlank()) {
            return qr.getShortUrl().getShortCode().trim();
        }
        if (qr.getId() != null) {
            Optional<UrlShortenerEntity> linked = urlShortenerRepo.findByQrCodeId(qr.getId());
            if (linked.isPresent() && linked.get().getShortCode() != null && !linked.get().getShortCode().isBlank()) {
                return linked.get().getShortCode().trim();
            }
        }
        return null;
    }

    private void sendErrorSafely(HttpServletResponse response, int status, String message) throws IOException {
        if (response.isCommitted()) {
            return;
        }
        try {
            response.sendError(status, message);
        } catch (IOException ex) {
            log.debug("Failed to send HTTP error {} to client: {}", status, ex.getMessage());
        }
    }

    private String getClientIp(@NonNull HttpServletRequest request) {
        String[] candidateHeaders = {"CF-Connecting-IP", "X-Real-IP", "X-Forwarded-For"};
        for (String header : candidateHeaders) {
            String value = request.getHeader(header);
            if (value != null && !value.isBlank()) {
                String firstIp = value.split(",")[0].trim();
                if (!firstIp.isEmpty() && !"unknown".equalsIgnoreCase(firstIp)) {
                    return firstIp;
                }
            }
        }
        String remoteAddr = request.getRemoteAddr();
        return (remoteAddr != null && !remoteAddr.isBlank()) ? remoteAddr.trim() : "unknown";
    }
}