package com.priyadarshini.URL_Shortener_Service_Application_POCO.redirection.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.repository.UrlShortenerRepo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.NoSuchElementException;

@Service
public class RedirectionService {

    private static final Logger log = LoggerFactory.getLogger(RedirectionService.class);

    private final RedirectionRedisService redirectionRedisService;
    private final UrlShortenerRepo urlShortenerRepo;

    public RedirectionService(
            RedirectionRedisService redirectionRedisService,
            UrlShortenerRepo urlShortenerRepo) {
        this.redirectionRedisService = redirectionRedisService;
        this.urlShortenerRepo = urlShortenerRepo;
    }

    @Transactional(readOnly = true)
    public String resolveOriginalUrl(String shortCode) {
        if (shortCode == null || shortCode.isBlank()) {
            throw new IllegalArgumentException("Short code must not be blank.");
        }

        String normalizedCode = shortCode.trim();

        try {
            String cachedUrl = redirectionRedisService.getCachedUrl(normalizedCode);
            if (cachedUrl != null && !cachedUrl.isBlank()) {
                return cachedUrl;
            }
        } catch (Exception ex) {
            log.debug("Redis cache read miss/error for short code '{}': {}", normalizedCode, ex.getMessage());
        }

        UrlShortenerEntity entity = urlShortenerRepo.findByShortCode(normalizedCode)
                .orElseThrow(() -> new NoSuchElementException("URL not found with short code: " + normalizedCode));

        LocalDateTime now = LocalDateTime.now();
        if (entity.getExpiresAt() != null && !entity.getExpiresAt().isAfter(now)) {
            evictQuietly(normalizedCode);
            throw new NoSuchElementException("Short URL has expired for code: " + normalizedCode);
        }

        String originalUrl = entity.getOriginalUrl();
        if (originalUrl == null || originalUrl.isBlank()) {
            throw new NoSuchElementException("Destination URL is missing for short code: " + normalizedCode);
        }

        try {
            redirectionRedisService.cacheUrl(normalizedCode, originalUrl);
        } catch (Exception ex) {
            log.debug("Redis cache write skipped/failed for short code '{}': {}", normalizedCode, ex.getMessage());
        }

        return originalUrl;
    }

    private void evictQuietly(String shortCode) {
        try {
            redirectionRedisService.evictUrl(shortCode);
        } catch (Exception ex) {
            log.debug("Failed to evict expired short code '{}' from Redis: {}", shortCode, ex.getMessage());
        }
    }
}