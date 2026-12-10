package com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.repository.ClickEventRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.repository.QrCodeGeneratorRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.redirection.service.RedirectionRedisService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.repository.UrlShortenerRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository.UserRepo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;

@Service
public class UrlCleanUpService {

    private static final Logger log = LoggerFactory.getLogger(UrlCleanUpService.class);

    private final UserRepo userRepository;
    private final UrlShortenerRepo urlRepository;
    private final QrCodeGeneratorRepo qrCodeGeneratorRepo;
    private final RedirectionRedisService redirectionRedisService;
    private final ClickEventRepo clickEventRepo;

    public UrlCleanUpService(
            UserRepo userRepository,
            UrlShortenerRepo urlRepository,
            QrCodeGeneratorRepo qrCodeGeneratorRepo,
            RedirectionRedisService redirectionRedisService,
            ClickEventRepo clickEventRepo) {
        this.userRepository = userRepository;
        this.urlRepository = urlRepository;
        this.qrCodeGeneratorRepo = qrCodeGeneratorRepo;
        this.redirectionRedisService = redirectionRedisService;
        this.clickEventRepo = clickEventRepo;
    }

    @Transactional
    public void deleteUrlByCode(String shortCode, String email) {
        if (shortCode == null || shortCode.isBlank()) {
            throw new IllegalArgumentException("Short code is required.");
        }
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Authenticated user email is required.");
        }

        String trimmedCode = shortCode.trim();
        String trimmedEmail = email.trim();

        UserEntity user = userRepository.findByEmail(trimmedEmail)
                .orElseThrow(() -> new IllegalArgumentException("User not found with email: " + trimmedEmail));

        UrlShortenerEntity url = urlRepository.findByShortCode(trimmedCode)
                .orElseThrow(() -> new IllegalArgumentException("URL not found with short code: " + trimmedCode));

        if (url.getUser() == null || !url.getUser().getId().equals(user.getId())) {
            throw new SecurityException("Unauthorized: You do not own this URL");
        }

        Long linkedQrId = detachLinkedQrIfPresent(url);

        if (user.getUrls() != null) {
            user.getUrls().remove(url);
        }

        urlRepository.delete(url);
        urlRepository.flush();
        evictSafely(trimmedCode);

        try {
            clickEventRepo.deleteByShortCode(trimmedCode);
            if (linkedQrId != null) {
                clickEventRepo.deleteByQrId(linkedQrId);
            }
        } catch (Exception ex) {
            log.warn("Deleted SQL URL '{}' (linkedQrId={}) but failed to purge MongoDB analytics: {}",
                    trimmedCode, linkedQrId, ex.getMessage());
        }

        log.info("Deleted short URL '{}' for user '{}'", trimmedCode, trimmedEmail);
    }

    @Scheduled(cron = "0 0 2 * * ?") // Runs every day at 2:00 AM
    @Transactional
    public void purgeExpiredGuestUrls() {
        LocalDateTime now = LocalDateTime.now();
        List<UrlShortenerEntity> expiredShortLinks = urlRepository.findExpiredGuestLinks(now);

        if (expiredShortLinks.isEmpty()) {
            log.debug("No expired guest short links found to purge at {}", now);
            return;
        }

        List<String> shortCodes = expiredShortLinks.stream()
                .map(UrlShortenerEntity::getShortCode)
                .filter(code -> code != null && !code.isBlank())
                .toList();

        List<Long> linkedQrIds = expiredShortLinks.stream()
                .map(this::detachLinkedQrIfPresent)
                .filter(Objects::nonNull)
                .toList();

        log.info("Purging {} expired guest short links at {}: {}", shortCodes.size(), now, shortCodes);

        urlRepository.deleteAll(expiredShortLinks);
        urlRepository.flush();
        log.info("Purged {} expired guest short links from MySQL.", expiredShortLinks.size());

        for (String shortCode : shortCodes) {
            evictSafely(shortCode);
        }

        try {
            long deletedAnalyticsCount = shortCodes.isEmpty()
                    ? 0L
                    : clickEventRepo.deleteByShortCodeIn(shortCodes);
            if (!linkedQrIds.isEmpty()) {
                clickEventRepo.deleteByQrIdIn(linkedQrIds);
            }
            log.info("Purged {} click analytics records from MongoDB for expired short links.", deletedAnalyticsCount);
        } catch (Exception ex) {
            log.warn("Purged expired SQL short links but failed to purge MongoDB analytics: {}", ex.getMessage());
        }
    }

    private Long detachLinkedQrIfPresent(UrlShortenerEntity url) {
        QrCodeEntity qr = url.getQrCode();
        if (qr == null) {
            qr = qrCodeGeneratorRepo.findByShortUrl_Id(url.getId()).orElse(null);
        }
        if (qr != null) {
            Long qrId = qr.getId();
            url.setQrCode(null);
            qr.setShortUrl(null);
            qrCodeGeneratorRepo.saveAndFlush(qr);
            return qrId;
        }
        return null;
    }

    private void evictSafely(String shortCode) {
        try {
            redirectionRedisService.evictUrl(shortCode);
        } catch (Exception ex) {
            log.warn("Failed to evict short code '{}' from Redis: {}", shortCode, ex.getMessage());
        }
    }
}