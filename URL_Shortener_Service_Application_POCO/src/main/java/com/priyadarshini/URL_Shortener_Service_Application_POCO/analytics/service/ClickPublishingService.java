package com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.document.ClickEventDocument;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;

import java.time.Instant;

@Service
public class ClickPublishingService {

    private final ApplicationEventPublisher eventPublisher;

    public ClickPublishingService(ApplicationEventPublisher eventPublisher) {
        this.eventPublisher = eventPublisher;
    }

    public void publishClick(String shortCode, HttpServletRequest request) {
        if (shortCode == null || shortCode.isBlank()) {
            throw new IllegalArgumentException("Short code must not be blank.");
        }

        String normalizedCode = shortCode.trim();
        String ipAddress = getClientIp(request);
        String userAgent = extractHeader(request, "User-Agent", "Unknown");
        String referer = extractHeader(request, "Referer", "Direct / None");
        String timestamp = Instant.now().toString();

        ClickEventDocument eventDocument = new ClickEventDocument(
                normalizedCode, timestamp, ipAddress, userAgent, referer, null
        );

        try {
            eventPublisher.publishEvent(eventDocument);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to publish click event for short code: " + normalizedCode, e);
        }
    }

    public void publishQrScan(Long qrId, String shortCode, HttpServletRequest request) {
        if (qrId == null) {
            throw new IllegalArgumentException("QR ID must not be null.");
        }

        String normalizedCode = (shortCode != null && !shortCode.isBlank()) ? shortCode.trim() : null;
        String ipAddress = getClientIp(request);
        String userAgent = extractHeader(request, "User-Agent", "Unknown");
        String referer = extractHeader(request, "Referer", "QR Scan");
        String timestamp = Instant.now().toString();

        ClickEventDocument eventDocument = new ClickEventDocument(
                qrId, normalizedCode, "QR", timestamp, ipAddress, userAgent, referer, null
        );

        try {
            eventPublisher.publishEvent(eventDocument);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to publish QR scan event for qrId: " + qrId, e);
        }
    }

    private String extractHeader(HttpServletRequest request, String headerName, String fallback) {
        if (request == null) {
            return fallback;
        }
        String value = request.getHeader(headerName);
        return (value == null || value.isBlank()) ? fallback : value.trim();
    }

    private String getClientIp(HttpServletRequest request) {
        if (request == null) {
            return "Unknown";
        }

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
        return (remoteAddr != null && !remoteAddr.isBlank()) ? remoteAddr.trim() : "Unknown";
    }
}