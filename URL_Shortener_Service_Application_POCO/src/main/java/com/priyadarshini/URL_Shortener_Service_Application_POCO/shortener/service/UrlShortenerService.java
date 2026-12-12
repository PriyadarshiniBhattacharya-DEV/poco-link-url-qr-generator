package com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.repository.QrCodeGeneratorRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.redirection.service.RedirectionRedisService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.dto.ShortUrlResponse;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.repository.UrlShortenerRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository.UserRepo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.URISyntaxException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;

@Service
public class UrlShortenerService {

    private static final int MAX_GUEST_URL_LIMIT = 5;
    private static final int GUEST_TTL_DAYS = 30;
    private static final int MAX_CODE_ATTEMPTS = 5;

    private final UserRepo userRepository;
    private final UrlShortenerRepo urlRepository;
    private final QrCodeGeneratorRepo qrCodeGeneratorRepo;
    private final ShortCodeGeneratorService codeGenerator;
    private final RedirectionRedisService redirectionRedisService;

    private static final Logger log = LoggerFactory.getLogger(UrlShortenerService.class);

    @Value("${app.base-url}")
    private String baseUrl;

    public UrlShortenerService(
            UrlShortenerRepo urlRepository,
            UserRepo userRepository,
            QrCodeGeneratorRepo qrCodeGeneratorRepo,
            ShortCodeGeneratorService codeGenerator,
            RedirectionRedisService redirectionRedisService) {
        this.urlRepository = urlRepository;
        this.userRepository = userRepository;
        this.qrCodeGeneratorRepo = qrCodeGeneratorRepo;
        this.codeGenerator = codeGenerator;
        this.redirectionRedisService = redirectionRedisService;
    }

    @Transactional(readOnly = true)
    public UrlShortenerEntity getQrEntityById(Long id) {
        return urlRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("URL not found."));
    }

    @Transactional(readOnly = true)
    public ShortUrlResponse getShortUrlResponseById(Long id) {
        UrlShortenerEntity url = getQrEntityById(id);
        return toResponse(url);
    }

    @Transactional
    public String shortenUrl(String originalUrl, String email, String guestToken) {
        UrlShortenerEntity entity = shortenUrlEntity(originalUrl, email, guestToken);
        return buildShortUrl(entity.getShortCode());
    }

    @Transactional
    public ShortUrlResponse shortenUrlResponse(String originalUrl, String email, String guestToken) {
        UrlShortenerEntity entity = shortenUrlEntity(originalUrl, email, guestToken);
        return toResponse(entity);
    }

    private UrlShortenerEntity shortenUrlEntity(String originalUrl, String email, String guestToken) {
        String normalizedUrl = (originalUrl != null) ? originalUrl.trim() : "";
        if (!isValidUrl(normalizedUrl)) {
            throw new IllegalArgumentException("Invalid URL format. Please include http:// or https://");
        }

        if (isAlreadyShortenedByUs(normalizedUrl)) {
            throw new IllegalArgumentException("Cannot shorten an existing POCO-LINK URL.");
        }

        String normalizedEmail = (email != null && !email.isBlank()) ? email.trim() : null;
        String normalizedGuestToken = (guestToken != null && !guestToken.isBlank()) ? guestToken.trim() : null;

        UserEntity user = null;
        if (normalizedEmail != null) {
            user = userRepository.findByEmail(normalizedEmail)
                    .orElseThrow(() -> new IllegalArgumentException("Authenticated user not found."));
        } else if (normalizedGuestToken == null) {
            throw new IllegalArgumentException("Guest session token is required for unauthenticated shortening.");
        }

        LocalDateTime now = LocalDateTime.now();

        List<UrlShortenerEntity> matchingUrls = urlRepository.findAllByOriginalUrl(normalizedUrl);
        if (!matchingUrls.isEmpty()) {
            if (user != null) {
                final UserEntity currentUser = user;
                Optional<UrlShortenerEntity> ownActive = matchingUrls.stream()
                        .filter(u -> u.getUser() != null && u.getUser().getId().equals(currentUser.getId()))
                        .filter(u -> u.getExpiresAt() == null || u.getExpiresAt().isAfter(now))
                        .findFirst();
                if (ownActive.isPresent()) {
                    UrlShortenerEntity existing = linkExistingQrIfPresent(ownActive.get(), normalizedUrl, user, normalizedGuestToken, now);
                    cacheSafely(existing.getShortCode(), existing.getOriginalUrl());
                    return existing;
                }

                Optional<UrlShortenerEntity> claimableGuest = matchingUrls.stream()
                        .filter(u -> u.getUser() == null
                                && normalizedGuestToken != null
                                && normalizedGuestToken.equals(u.getGuestIdentifier()))
                        .filter(u -> u.getExpiresAt() == null || u.getExpiresAt().isAfter(now))
                        .findFirst();
                if (claimableGuest.isPresent()) {
                    UrlShortenerEntity existing = claimableGuest.get();
                    existing.setUser(user);
                    existing.setGuestIdentifier(null);
                    existing.setExpiresAt(null);
                    existing = linkExistingQrIfPresent(existing, normalizedUrl, user, normalizedGuestToken, now);
                    cacheSafely(existing.getShortCode(), existing.getOriginalUrl());
                    return existing;
                }
            } else {
                Optional<UrlShortenerEntity> guestActive = matchingUrls.stream()
                        .filter(u -> u.getUser() == null
                                && normalizedGuestToken.equals(u.getGuestIdentifier()))
                        .filter(u -> u.getExpiresAt() == null || u.getExpiresAt().isAfter(now))
                        .findFirst();
                if (guestActive.isPresent()) {
                    UrlShortenerEntity existing = linkExistingQrIfPresent(guestActive.get(), normalizedUrl, null, normalizedGuestToken, now);
                    cacheSafely(existing.getShortCode(), existing.getOriginalUrl());
                    return existing;
                }
            }

            Optional<UrlShortenerEntity> anyActive = matchingUrls.stream()
                    .filter(u -> u.getExpiresAt() == null || u.getExpiresAt().isAfter(now))
                    .findFirst();
            if (anyActive.isPresent() && user != null) {
                UrlShortenerEntity existing = linkExistingQrIfPresent(anyActive.get(), normalizedUrl, user, normalizedGuestToken, now);
                cacheSafely(existing.getShortCode(), existing.getOriginalUrl());
                return existing;
            }
        }

        if (user == null) {
            List<UrlShortenerEntity> guestUrls = urlRepository.findByGuestIdentifier(normalizedGuestToken)
                    .orElseGet(List::of);
            long activeGuestCount = guestUrls.stream()
                    .filter(u -> u.getExpiresAt() == null || u.getExpiresAt().isAfter(now))
                    .count();
            if (activeGuestCount >= MAX_GUEST_URL_LIMIT) {
                throw new IllegalArgumentException(
                        "Guest users can only create up to " + MAX_GUEST_URL_LIMIT + " links. Please sign up to create more."
                );
            }
        }

        String shortCode = generateUniqueShortCode();
        String assignedGuestId = (user == null) ? normalizedGuestToken : null;

        UrlShortenerEntity newUrl = new UrlShortenerEntity(normalizedUrl, shortCode, user, assignedGuestId);
        newUrl.setExpiresAt((user == null) ? now.plusDays(GUEST_TTL_DAYS) : null);

        UrlShortenerEntity saved = linkExistingQrIfPresent(newUrl, normalizedUrl, user, normalizedGuestToken, now);
        cacheSafely(shortCode, saved.getOriginalUrl());

        return saved;
    }

    private UrlShortenerEntity linkExistingQrIfPresent(
            UrlShortenerEntity urlEntity,
            String targetUrl,
            UserEntity user,
            String guestToken,
            LocalDateTime now) {
        if (urlEntity.getQrCode() == null) {
            Optional<QrCodeEntity> existingQr = findExistingQrForTarget(targetUrl, user, guestToken, now);
            if (existingQr.isEmpty() && urlEntity.getShortCode() != null && !urlEntity.getShortCode().isBlank()) {
                existingQr = findExistingQrForTarget(buildShortUrl(urlEntity.getShortCode()), user, guestToken, now);
            }
            if (existingQr.isPresent()) {
                QrCodeEntity qr = existingQr.get();
                if (user != null) {
                    qr.setUser(user);
                    qr.setGuestIdentifier(null);
                    qr.setExpiresAt(null);
                }
                QrCodeEntity savedQr = qrCodeGeneratorRepo.saveAndFlush(qr);
                urlEntity.setQrCode(savedQr);
            }
        }
        return urlRepository.saveAndFlush(urlEntity);
    }

    private Optional<QrCodeEntity> findExistingQrForTarget(
            String targetUrl,
            UserEntity user,
            String guestToken,
            LocalDateTime now) {
        if (user != null) {
            Optional<QrCodeEntity> byUser = qrCodeGeneratorRepo
                    .findFirstByUser_IdAndTargetUrlOrderByCreatedAtDesc(user.getId(), targetUrl);
            if (byUser.isPresent()) {
                return byUser;
            }
        }
        if (guestToken != null && !guestToken.isBlank()) {
            return qrCodeGeneratorRepo
                    .findFirstByGuestIdentifierAndTargetUrlOrderByCreatedAtDesc(guestToken, targetUrl)
                    .filter(qr -> qr.getExpiresAt() == null || qr.getExpiresAt().isAfter(now));
        }
        return Optional.empty();
    }

    private String generateUniqueShortCode() {
        for (int attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
            String candidate = codeGenerator.generateShortCode();
            if (!urlRepository.existsByShortCode(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to generate a unique short code. Please try again.");
    }

    public String getShortUrl(UrlShortenerEntity url) {
        if (url == null) {
            return null;
        }

        String shortCode = url.getShortCode();
        if (shortCode == null || shortCode.isBlank()) {
            return null;
        }

        return buildShortUrl(shortCode.trim());
    }

    public ShortUrlResponse toResponse(UrlShortenerEntity url) {
        if (url == null) {
            return null;
        }
        Long qrId = (url.getQrCode() != null) ? url.getQrCode().getId() : null;
        return new ShortUrlResponse(
                url.getId(),
                url.getOriginalUrl(),
                url.getShortCode(),
                buildShortUrl(url.getShortCode()),
                qrId,
                url.getCreatedAt(),
                url.getExpiresAt()
        );
    }

    private String buildShortUrl(String shortCode) {
        String cleanBase = (baseUrl != null) ? baseUrl.replaceAll("/+$", "") : "";
        return cleanBase + "/" + shortCode;
    }

    private boolean isAlreadyShortenedByUs(String candidateUrl) {
        if (baseUrl == null || baseUrl.isBlank()) return false;
        try {
            URI candidateUri = URI.create(candidateUrl);
            URI baseUri = URI.create(baseUrl.trim());
            return candidateUri.getHost() != null
                    && baseUri.getHost() != null
                    && candidateUri.getHost().equalsIgnoreCase(baseUri.getHost());
        } catch (Exception e) {
            return false;
        }
    }

    private void cacheSafely(String shortCode, String originalUrl) {
        try {
            redirectionRedisService.cacheUrl(shortCode, originalUrl);
        } catch (Exception ignored) {
            log.warn("Failed to cache shortCode '{}' in Redis: {}", shortCode, ignored.getMessage());
        }
    }

    public static boolean isValidUrl(String urlString) {
        if (urlString == null || urlString.isBlank()) {
            return false;
        }
        try {
            URI uri = new URI(urlString.trim());
            String scheme = uri.getScheme();
            boolean hasValidScheme = scheme != null
                    && (scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"));
            boolean hasHost = uri.getHost() != null && !uri.getHost().isBlank();
            return hasValidScheme && hasHost && Objects.nonNull(uri.getRawSchemeSpecificPart());
        } catch (URISyntaxException e) {
            return false;
        }
    }
}