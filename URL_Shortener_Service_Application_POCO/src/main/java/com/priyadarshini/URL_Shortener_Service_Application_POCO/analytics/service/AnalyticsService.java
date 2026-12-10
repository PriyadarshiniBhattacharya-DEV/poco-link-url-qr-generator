package com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.document.ClickEventDocument;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.repository.ClickEventRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.repository.QrCodeGeneratorRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.repository.UrlShortenerRepo;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.NoSuchElementException;

@Service
public class AnalyticsService {

    private final ClickEventRepo clickEventRepository;
    private final UrlShortenerRepo urlShortenerRepo;
    private final QrCodeGeneratorRepo qrCodeGeneratorRepo;

    public AnalyticsService(
            ClickEventRepo clickEventRepository,
            UrlShortenerRepo urlShortenerRepo,
            QrCodeGeneratorRepo qrCodeGeneratorRepo) {
        this.clickEventRepository = clickEventRepository;
        this.urlShortenerRepo = urlShortenerRepo;
        this.qrCodeGeneratorRepo = qrCodeGeneratorRepo;
    }

    public List<ClickEventDocument> getClicksByShortCode(String shortCode) {
        if (shortCode == null || shortCode.isBlank()) {
            throw new IllegalArgumentException("Short code must not be blank.");
        }

        String normalizedCode = shortCode.trim();
        try {
            List<ClickEventDocument> clicks = clickEventRepository.findByShortCode(normalizedCode);
            return (clicks != null) ? clicks : List.of();
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to fetch click analytics for short code: " + normalizedCode, e);
        }
    }

    public boolean validateOwnership(String shortCode, String currentUserEmail) {
        if (shortCode == null || shortCode.isBlank()) {
            throw new IllegalArgumentException("Short code must not be blank.");
        }
        if (currentUserEmail == null || currentUserEmail.isBlank()) {
            throw new IllegalArgumentException("Current user email must not be blank.");
        }

        String normalizedCode = shortCode.trim();
        String normalizedEmail = currentUserEmail.trim();

        UrlShortenerEntity url = urlShortenerRepo.findByShortCode(normalizedCode)
                .orElseThrow(() -> new NoSuchElementException("URL not found with short code: " + normalizedCode));

        return url.getUser() != null
                && url.getUser().getEmail() != null
                && url.getUser().getEmail().trim().equalsIgnoreCase(normalizedEmail);
    }

    public List<ClickEventDocument> getClicksByQrId(Long qrId) {
        if (qrId == null) {
            throw new IllegalArgumentException("QR ID must not be null.");
        }

        try {
            List<ClickEventDocument> clicks = clickEventRepository.findByQrId(qrId);
            return (clicks != null) ? clicks : List.of();
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to fetch click analytics for QR ID: " + qrId, e);
        }
    }

    public boolean validateQrOwnership(Long qrId, String currentUserEmail) {
        if (qrId == null) {
            throw new IllegalArgumentException("QR ID must not be null.");
        }
        if (currentUserEmail == null || currentUserEmail.isBlank()) {
            throw new IllegalArgumentException("Current user email must not be blank.");
        }

        String normalizedEmail = currentUserEmail.trim();

        QrCodeEntity qr = qrCodeGeneratorRepo.findById(qrId)
                .orElseThrow(() -> new NoSuchElementException("QR code not found with id: " + qrId));

        if (qr.getUser() != null
                && qr.getUser().getEmail() != null
                && qr.getUser().getEmail().trim().equalsIgnoreCase(normalizedEmail)) {
            return true;
        }

        UrlShortenerEntity linkedUrl = qr.getShortUrl();
        return linkedUrl != null
                && linkedUrl.getUser() != null
                && linkedUrl.getUser().getEmail() != null
                && linkedUrl.getUser().getEmail().trim().equalsIgnoreCase(normalizedEmail);
    }
}