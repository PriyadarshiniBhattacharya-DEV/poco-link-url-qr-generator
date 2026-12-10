package com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.repository.ClickEventRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.repository.QrCodeGeneratorRepo;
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
public class QrCleanUpService {

    private static final Logger log = LoggerFactory.getLogger(QrCleanUpService.class);

    private final QrCodeGeneratorRepo qrCodeGeneratorRepo;
    private final UrlShortenerRepo urlShortenerRepo;
    private final UserRepo userRepo;
    private final ClickEventRepo clickEventRepo;

    public QrCleanUpService(
            QrCodeGeneratorRepo qrCodeGeneratorRepo,
            UrlShortenerRepo urlShortenerRepo,
            UserRepo userRepo,
            ClickEventRepo clickEventRepo) {
        this.qrCodeGeneratorRepo = qrCodeGeneratorRepo;
        this.urlShortenerRepo = urlShortenerRepo;
        this.userRepo = userRepo;
        this.clickEventRepo = clickEventRepo;
    }

    @Transactional
    public void deleteQrById(Long qrId, String email) {
        if (qrId == null) {
            throw new IllegalArgumentException("QR code ID is required.");
        }
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Authenticated user email is required.");
        }

        String trimmedEmail = email.trim();
        UserEntity user = userRepo.findByEmail(trimmedEmail)
                .orElseThrow(() -> new IllegalArgumentException("User not found with email: " + trimmedEmail));

        QrCodeEntity qrCode = qrCodeGeneratorRepo.findById(qrId)
                .orElseThrow(() -> new IllegalArgumentException("QR code not found with id: " + qrId));

        if (qrCode.getUser() == null || !qrCode.getUser().getId().equals(user.getId())) {
            throw new SecurityException("Unauthorized: You do not own this QR code");
        }

        detachShortUrl(qrCode);
        qrCodeGeneratorRepo.delete(qrCode);
        qrCodeGeneratorRepo.flush();

        try {
            clickEventRepo.deleteByQrId(qrId);
        } catch (Exception ex) {
            log.warn("Deleted SQL QR '{}' but failed to purge MongoDB click events: {}", qrId, ex.getMessage());
        }

        log.info("Deleted QR code '{}' for user '{}'", qrId, trimmedEmail);
    }

    @Scheduled(cron = "0 15 2 * * ?") // Runs daily at 2:15 AM
    @Transactional
    public void purgeExpiredGuestQrCodes() {
        LocalDateTime now = LocalDateTime.now();
        List<QrCodeEntity> expiredQrs = qrCodeGeneratorRepo.findExpiredGuestQrCodes(now);

        if (expiredQrs.isEmpty()) {
            log.debug("No expired guest QR codes found to purge at {}", now);
            return;
        }

        List<Long> expiredQrIds = expiredQrs.stream()
                .map(QrCodeEntity::getId)
                .filter(Objects::nonNull)
                .toList();

        for (QrCodeEntity qr : expiredQrs) {
            detachShortUrl(qr);
        }

        qrCodeGeneratorRepo.deleteAll(expiredQrs);
        qrCodeGeneratorRepo.flush();

        if (!expiredQrIds.isEmpty()) {
            try {
                clickEventRepo.deleteByQrIdIn(expiredQrIds);
            } catch (Exception ex) {
                log.warn("Purged {} SQL guest QRs but failed to purge MongoDB click events: {}",
                        expiredQrIds.size(), ex.getMessage());
            }
        }

        log.info("Purged {} expired guest QR codes at {}", expiredQrs.size(), now);
    }

    private void detachShortUrl(QrCodeEntity qrCode) {
        UrlShortenerEntity linkedUrl = qrCode.getShortUrl();
        if (linkedUrl != null) {
            linkedUrl.setQrCode(null);
            qrCode.setShortUrl(null);
            urlShortenerRepo.saveAndFlush(linkedUrl);
        }
    }
}