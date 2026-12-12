package com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.service;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.dto.QrCodeResponse;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.dto.QrGenerateRequest;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.repository.QrCodeGeneratorRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.repository.UrlShortenerRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service.UrlShortenerService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository.UserRepo;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.security.Principal;
import java.time.LocalDateTime;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class QrCodeGeneratorService {

    private static final int QR_SIZE_PX = 300;
    private static final String FORMAT_PNG = "PNG";
    private static final int MAX_GUEST_QR_LIMIT = 5;
    private static final int GUEST_EXPIRY_DAYS = 30;

    private final QrCodeGeneratorRepo qrCodeGeneratorRepo;
    private final UrlShortenerRepo urlShortenerRepo;
    private final UserRepo userRepo;

    @Value("${app.base-url}")
    private String baseUrl;

    @Value("${app.qr.scan-base-url:${app.base-url}}")
    private String qrScanBaseUrl;

    public QrCodeGeneratorService(
            QrCodeGeneratorRepo qrCodeGeneratorRepo,
            UrlShortenerRepo urlShortenerRepo,
            UserRepo userRepo) {
        this.qrCodeGeneratorRepo = qrCodeGeneratorRepo;
        this.urlShortenerRepo = urlShortenerRepo;
        this.userRepo = userRepo;
    }

    @Transactional
    public QrCodeResponse generateStandaloneQr(QrGenerateRequest request, Principal principal, String guestToken) {
        String rawUrl = request != null ? request.url() : null;
        if (!UrlShortenerService.isValidUrl(rawUrl)) {
            throw new IllegalArgumentException("Invalid URL format. Please include http:// or https://");
        }

        String normalizedUrl = rawUrl.trim();
        String resolvedGuest = resolveGuestToken(request, guestToken);
        String email = (principal != null && principal.getName() != null && !principal.getName().isBlank())
                ? principal.getName().trim()
                : null;

        UserEntity user = (email != null)
                ? userRepo.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found with email: " + email))
                : null;

        if (user == null && (resolvedGuest == null || resolvedGuest.isBlank())) {
            throw new IllegalArgumentException("Guest token is required for unauthenticated QR generation.");
        }

        LocalDateTime now = LocalDateTime.now();

        // 1. Check urls table first (by short link or by original URL)
        Optional<UrlShortenerEntity> matchedShortUrl = matchOwnedShortUrl(normalizedUrl, user, resolvedGuest, now);
        if (matchedShortUrl.isEmpty()) {
            matchedShortUrl = findMatchingShortUrlForOriginal(normalizedUrl, user, resolvedGuest, now);
        }

        if (matchedShortUrl.isPresent()) {
            UrlShortenerEntity linkedUrl = matchedShortUrl.get();
            String expectedShortLink = buildShortLink(linkedUrl.getShortCode());
            String originalTargetUrl = (linkedUrl.getOriginalUrl() != null && !linkedUrl.getOriginalUrl().isBlank())
                    ? linkedUrl.getOriginalUrl().trim()
                    : expectedShortLink;

            // Search qr_codes table via linkedUrl, original URL, or short link
            QrCodeEntity existingQr = findExistingQrForShortUrl(linkedUrl, user, resolvedGuest, now);
            if (existingQr == null) {
                existingQr = findExistingDirectQr(originalTargetUrl, user, resolvedGuest, now).orElse(null);
            }
            if (existingQr == null) {
                existingQr = findExistingDirectQr(expectedShortLink, user, resolvedGuest, now).orElse(null);
            }

            if (existingQr != null) {
                existingQr.setTargetUrl(originalTargetUrl);
                return linkAndPersistQrWithShortUrl(
                        existingQr, linkedUrl, originalTargetUrl, user, resolvedGuest, now
                );
            }

            enforceGuestLimitIfNeeded(user, resolvedGuest, now);

            QrCodeEntity qrCode = new QrCodeEntity();
            qrCode.setTargetUrl(originalTargetUrl);
            qrCode.setQrImageData(generatePngBytes(originalTargetUrl));
            return linkAndPersistQrWithShortUrl(
                    qrCode, linkedUrl, originalTargetUrl, user, resolvedGuest, now
            );
        }

        // 2. Not in urls table yet: check if qr_codes table already has a matching QR for this URL
        Optional<QrCodeEntity> existingDirectQr = findExistingDirectQr(normalizedUrl, user, resolvedGuest, now);
        if (existingDirectQr.isPresent()) {
            QrCodeEntity existing = existingDirectQr.get();
            ensureScanEncodedImage(existing, normalizedUrl);
            return toResponse(qrCodeGeneratorRepo.saveAndFlush(existing));
        }

        enforceGuestLimitIfNeeded(user, resolvedGuest, now);

        QrCodeEntity qrCode = new QrCodeEntity();
        qrCode.setTargetUrl(normalizedUrl);
        qrCode.setQrImageData(generatePngBytes(normalizedUrl));
        applyOwner(qrCode, user, resolvedGuest, now, null);

        QrCodeEntity savedQr = qrCodeGeneratorRepo.saveAndFlush(qrCode);
        ensureScanEncodedImage(savedQr, normalizedUrl);
        return toResponse(qrCodeGeneratorRepo.saveAndFlush(savedQr));
    }

    @Transactional
    public QrCodeResponse generateOrGetForShortUrl(Long shortUrlId, Principal principal) {
        if (shortUrlId == null) {
            throw new IllegalArgumentException("Short URL ID is required.");
        }

        UrlShortenerEntity shortUrl = urlShortenerRepo.findById(shortUrlId)
                .orElseThrow(() -> new IllegalArgumentException("Shortened URL not found."));

        LocalDateTime now = LocalDateTime.now();
        if (shortUrl.getExpiresAt() != null && shortUrl.getExpiresAt().isBefore(now)) {
            throw new IllegalArgumentException("This shortened URL has expired.");
        }

        UserEntity currentUser = null;
        if (shortUrl.getUser() != null) {
            if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
                throw new SecurityException("Unauthorized: Please log in to access this short URL's QR code.");
            }
            currentUser = userRepo.findByEmail(principal.getName().trim())
                    .orElseThrow(() -> new IllegalArgumentException("User not found with email: " + principal.getName()));
            if (!shortUrl.getUser().getId().equals(currentUser.getId())) {
                throw new SecurityException("Unauthorized: You do not own this short URL.");
            }
        }

        String shortLink = buildShortLink(shortUrl.getShortCode());
        String originalTargetUrl = (shortUrl.getOriginalUrl() != null && !shortUrl.getOriginalUrl().isBlank())
                ? shortUrl.getOriginalUrl().trim()
                : shortLink;

        QrCodeEntity existing = findExistingQrForShortUrl(shortUrl, currentUser, shortUrl.getGuestIdentifier(), now);
        if (existing == null && shortUrl.getOriginalUrl() != null && !shortUrl.getOriginalUrl().isBlank()) {
            existing = findExistingDirectQr(originalTargetUrl, currentUser, shortUrl.getGuestIdentifier(), now).orElse(null);
        }
        if (existing == null) {
            existing = findExistingDirectQr(shortLink, currentUser, shortUrl.getGuestIdentifier(), now).orElse(null);
        }

        UserEntity effectiveOwner = (currentUser != null) ? currentUser : shortUrl.getUser();

        if (existing != null) {
            existing.setTargetUrl(originalTargetUrl);
            return linkAndPersistQrWithShortUrl(
                    existing, shortUrl, originalTargetUrl, effectiveOwner, shortUrl.getGuestIdentifier(), now
            );
        }

        QrCodeEntity qrCode = new QrCodeEntity();
        qrCode.setTargetUrl(originalTargetUrl);
        qrCode.setQrImageData(generatePngBytes(originalTargetUrl));
        return linkAndPersistQrWithShortUrl(
                qrCode, shortUrl, originalTargetUrl, effectiveOwner, shortUrl.getGuestIdentifier(), now
        );
    }

    private QrCodeResponse linkAndPersistQrWithShortUrl(
            QrCodeEntity qrCode,
            UrlShortenerEntity shortUrl,
            String targetUrl,
            UserEntity user,
            String guestToken,
            LocalDateTime now) {
        if (targetUrl != null && !targetUrl.isBlank()) {
            qrCode.setTargetUrl(targetUrl.trim());
        } else if (qrCode.getTargetUrl() == null || qrCode.getTargetUrl().isBlank()) {
            qrCode.setTargetUrl(buildShortLink(shortUrl.getShortCode()));
        }
        if (qrCode.getQrImageData() == null || qrCode.getQrImageData().length == 0) {
            qrCode.setQrImageData(generatePngBytes(qrCode.getTargetUrl()));
        }
        applyOwner(qrCode, user, guestToken, now, shortUrl.getExpiresAt());

        // 1. Save QR first so it has a generated ID
        QrCodeEntity savedQr = qrCodeGeneratorRepo.saveAndFlush(qrCode);

        // 2. Encode scan URL containing the persisted QR ID and flush
        ensureScanEncodedImage(savedQr, qrCode.getTargetUrl());
        savedQr = qrCodeGeneratorRepo.saveAndFlush(savedQr);

        // 3. Synchronize both sides and flush owning UrlShortenerEntity (urls.qr_code_id)
        shortUrl.setQrCode(savedQr);
        urlShortenerRepo.saveAndFlush(shortUrl);

        return toResponse(savedQr);
    }

    private Optional<UrlShortenerEntity> findMatchingShortUrlForOriginal(
            String originalUrl,
            UserEntity currentUser,
            String guestToken,
            LocalDateTime now) {
        List<UrlShortenerEntity> candidates = urlShortenerRepo.findAllByOriginalUrl(originalUrl);
        if (candidates.isEmpty()) {
            return Optional.empty();
        }

        if (currentUser != null) {
            Optional<UrlShortenerEntity> owned = candidates.stream()
                    .filter(u -> u.getUser() != null && u.getUser().getId().equals(currentUser.getId()))
                    .filter(u -> u.getExpiresAt() == null || u.getExpiresAt().isAfter(now))
                    .findFirst();
            if (owned.isPresent()) {
                return owned;
            }

            Optional<UrlShortenerEntity> claimable = candidates.stream()
                    .filter(u -> u.getUser() == null
                            && guestToken != null
                            && guestToken.equals(u.getGuestIdentifier()))
                    .filter(u -> u.getExpiresAt() == null || u.getExpiresAt().isAfter(now))
                    .findFirst();
            if (claimable.isPresent()) {
                UrlShortenerEntity url = claimable.get();
                url.setUser(currentUser);
                url.setGuestIdentifier(null);
                url.setExpiresAt(null);
                return Optional.of(urlShortenerRepo.saveAndFlush(url));
            }
        } else if (guestToken != null && !guestToken.isBlank()) {
            return candidates.stream()
                    .filter(u -> u.getUser() == null && guestToken.equals(u.getGuestIdentifier()))
                    .filter(u -> u.getExpiresAt() == null || u.getExpiresAt().isAfter(now))
                    .findFirst();
        }

        return Optional.empty();
    }

    @Transactional(readOnly = true)
    public QrCodeEntity getQrEntityById(Long id) {
        return qrCodeGeneratorRepo.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("QR code not found."));
    }

    @Transactional(readOnly = true)
    public QrCodeEntity getQrEntityByShortUrlId(Long shortUrlId) {
        UrlShortenerEntity url = urlShortenerRepo.findById(shortUrlId)
                .orElseThrow(() -> new IllegalArgumentException("Shortened URL not found."));
        if (url.getQrCode() != null) {
            return url.getQrCode();
        }
        return qrCodeGeneratorRepo.findByShortUrl_Id(shortUrlId)
                .orElseThrow(() -> new IllegalArgumentException("No QR code found for this shortened URL."));
    }

    private void ensureScanEncodedImage(QrCodeEntity qrCode, String fallbackContent) {
        if (qrCode == null) {
            return;
        }
        if (qrCode.getId() != null) {
            qrCode.setQrImageData(generatePngBytes(buildQrScanUrl(qrCode.getId())));
        } else if (qrCode.getQrImageData() == null || qrCode.getQrImageData().length == 0) {
            String content = (qrCode.getTargetUrl() != null && !qrCode.getTargetUrl().isBlank())
                    ? qrCode.getTargetUrl()
                    : fallbackContent;
            if (content != null && !content.isBlank()) {
                qrCode.setQrImageData(generatePngBytes(content));
            }
        }
    }

    private String buildQrScanUrl(Long qrId) {
        String rawScanBase = (qrScanBaseUrl != null && !qrScanBaseUrl.isBlank())
                ? qrScanBaseUrl.trim()
                : baseUrl;
        String cleanBase = (rawScanBase != null && !rawScanBase.isBlank())
                ? rawScanBase.replaceAll("/+$", "")
                : "http://localhost:8080";
        return cleanBase + "/api/qr/" + qrId + "/scan";
    }

    private QrCodeEntity findExistingQrForShortUrl(
            UrlShortenerEntity linkedUrl,
            UserEntity user,
            String guestToken,
            LocalDateTime now) {
        if (linkedUrl.getQrCode() != null) {
            return linkedUrl.getQrCode();
        }

        if (linkedUrl.getId() != null) {
            Optional<QrCodeEntity> byShortUrlId = qrCodeGeneratorRepo.findByShortUrl_Id(linkedUrl.getId());
            if (byShortUrlId.isPresent()) {
                return byShortUrlId.get();
            }
        }

        if (linkedUrl.getOriginalUrl() != null && !linkedUrl.getOriginalUrl().isBlank()) {
            Optional<QrCodeEntity> byOriginal = findExistingDirectQr(linkedUrl.getOriginalUrl().trim(), user, guestToken, now);
            if (byOriginal.isPresent()) {
                return byOriginal.get();
            }
        }

        String expectedShortLink = buildShortLink(linkedUrl.getShortCode());
        return findExistingDirectQr(expectedShortLink, user, guestToken, now).orElse(null);
    }

    private Optional<QrCodeEntity> findExistingDirectQr(
            String targetUrl,
            UserEntity user,
            String guestToken,
            LocalDateTime now) {
        if (user != null) {
            return qrCodeGeneratorRepo.findFirstByUser_IdAndTargetUrlOrderByCreatedAtDesc(user.getId(), targetUrl);
        }
        if (guestToken != null && !guestToken.isBlank()) {
            return qrCodeGeneratorRepo.findFirstByGuestIdentifierAndTargetUrlOrderByCreatedAtDesc(guestToken, targetUrl)
                    .filter(qr -> qr.getExpiresAt() == null || qr.getExpiresAt().isAfter(now));
        }
        return Optional.empty();
    }

    private void applyOwner(
            QrCodeEntity qrCode,
            UserEntity user,
            String guestToken,
            LocalDateTime now,
            LocalDateTime explicitExpiry) {
        if (user != null) {
            qrCode.setUser(user);
            qrCode.setGuestIdentifier(null);
            qrCode.setExpiresAt(null);
        } else {
            qrCode.setUser(null);
            qrCode.setGuestIdentifier(guestToken);
            qrCode.setExpiresAt(explicitExpiry != null ? explicitExpiry : now.plusDays(GUEST_EXPIRY_DAYS));
        }
    }

    private void enforceGuestLimitIfNeeded(UserEntity user, String resolvedGuest, LocalDateTime now) {
        if (user == null) {
            long activeGuestQrCount = qrCodeGeneratorRepo.findByGuestIdentifierOrderByCreatedAtDesc(resolvedGuest)
                    .stream()
                    .filter(qr -> qr.getExpiresAt() == null || qr.getExpiresAt().isAfter(now))
                    .count();
            if (activeGuestQrCount >= MAX_GUEST_QR_LIMIT) {
                throw new IllegalArgumentException(
                        "Guest users can only create up to " + MAX_GUEST_QR_LIMIT + " QR codes. Please sign up to create more."
                );
            }
        }
    }

    private Optional<UrlShortenerEntity> matchOwnedShortUrl(
            String rawTargetUrl,
            UserEntity currentUser,
            String guestToken,
            LocalDateTime now) {
        if (baseUrl == null || baseUrl.isBlank()) {
            return Optional.empty();
        }
        try {
            URI targetUri = URI.create(rawTargetUrl.trim());
            URI baseUri = URI.create(baseUrl.trim());

            if (targetUri.getHost() == null || baseUri.getHost() == null
                    || !targetUri.getHost().equalsIgnoreCase(baseUri.getHost())) {
                return Optional.empty();
            }

            if (targetUri.getPort() != -1 && baseUri.getPort() != -1
                    && targetUri.getPort() != baseUri.getPort()) {
                return Optional.empty();
            }

            String path = targetUri.getPath();
            if (path == null || path.isBlank()) {
                return Optional.empty();
            }

            String trimmedPath = path.replaceAll("/+$", "");
            int lastSlash = trimmedPath.lastIndexOf('/');
            String candidateCode = (lastSlash >= 0) ? trimmedPath.substring(lastSlash + 1) : trimmedPath;

            if (candidateCode.isBlank()) {
                return Optional.empty();
            }

            Optional<UrlShortenerEntity> foundOpt = urlShortenerRepo.findByShortCode(candidateCode);
            if (foundOpt.isEmpty()) {
                return Optional.empty();
            }

            UrlShortenerEntity shortUrl = foundOpt.get();
            if (shortUrl.getExpiresAt() != null && shortUrl.getExpiresAt().isBefore(now)) {
                throw new IllegalArgumentException("This POCO-LINK has expired.");
            }

            if (currentUser != null) {
                if (shortUrl.getUser() != null && shortUrl.getUser().getId().equals(currentUser.getId())) {
                    return Optional.of(shortUrl);
                }
                if (shortUrl.getUser() == null
                        && guestToken != null
                        && guestToken.equals(shortUrl.getGuestIdentifier())) {
                    shortUrl.setUser(currentUser);
                    shortUrl.setGuestIdentifier(null);
                    shortUrl.setExpiresAt(null);
                    return Optional.of(urlShortenerRepo.saveAndFlush(shortUrl));
                }
                return Optional.empty();
            } else {
                if (shortUrl.getUser() == null
                        && guestToken != null
                        && guestToken.equals(shortUrl.getGuestIdentifier())) {
                    return Optional.of(shortUrl);
                }
                return Optional.empty();
            }
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            return Optional.empty();
        }
    }

    private String resolveGuestToken(QrGenerateRequest request, String headerToken) {
        if (headerToken != null && !headerToken.isBlank()) {
            return headerToken.trim();
        }
        if (request != null && request.guestIdentifier() != null && !request.guestIdentifier().isBlank()) {
            return request.guestIdentifier().trim();
        }
        return null;
    }

    private String buildShortLink(String shortCode) {
        String cleanBase = (baseUrl != null && !baseUrl.isBlank())
                ? baseUrl.replaceAll("/+$", "")
                : "http://localhost:8080";
        return cleanBase + "/" + shortCode;
    }

    private byte[] generatePngBytes(String content) {
        try {
            Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
            hints.put(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M);
            hints.put(EncodeHintType.CHARACTER_SET, "UTF-8");
            hints.put(EncodeHintType.MARGIN, 2);

            QRCodeWriter writer = new QRCodeWriter();
            BitMatrix bitMatrix = writer.encode(content, BarcodeFormat.QR_CODE, QR_SIZE_PX, QR_SIZE_PX, hints);

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            MatrixToImageWriter.writeToStream(bitMatrix, FORMAT_PNG, out);
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("Failed to generate QR code PNG.", e);
        }
    }

    public QrCodeResponse toResponse(QrCodeEntity qrCode) {
        return new QrCodeResponse(
                qrCode.getId(),
                qrCode.getTargetUrl(),
                "/api/qr/" + qrCode.getId() + "/image",
                qrCode.getShortUrl() != null ? qrCode.getShortUrl().getId() : null,
                qrCode.getCreatedAt(),
                qrCode.getExpiresAt()
        );
    }

    public String getQrShortUrl(QrCodeEntity qrCode) {
        if (qrCode == null || qrCode.getShortUrl() == null) {
            return null;
        }

        String shortCode = qrCode.getShortUrl().getShortCode();
        if (shortCode == null || shortCode.isBlank()) {
            return null;
        }

        return buildShortLink(shortCode.trim());
    }
}