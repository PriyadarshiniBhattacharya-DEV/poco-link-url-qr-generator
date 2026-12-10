package com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.dto.QrCodeResponse;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.repository.QrCodeGeneratorRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository.UserRepo;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.Principal;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class QrClaimingService {

    private final QrCodeGeneratorRepo qrCodeGeneratorRepo;
    private final UserRepo userRepo;
    private final QrCodeGeneratorService qrCodeGeneratorService;

    public QrClaimingService(
            QrCodeGeneratorRepo qrCodeGeneratorRepo,
            UserRepo userRepo,
            QrCodeGeneratorService qrCodeGeneratorService) {
        this.qrCodeGeneratorRepo = qrCodeGeneratorRepo;
        this.userRepo = userRepo;
        this.qrCodeGeneratorService = qrCodeGeneratorService;
    }

    @Transactional
    public int claimGuestQrCodes(String guestToken, Principal principal) {
        UserEntity user = requireUser(principal);
        if (guestToken == null || guestToken.isBlank()) {
            throw new IllegalArgumentException("Guest token is required.");
        }

        String trimmedToken = guestToken.trim();
        LocalDateTime now = LocalDateTime.now();

        List<QrCodeEntity> guestQrs = qrCodeGeneratorRepo.findByGuestIdentifierOrderByCreatedAtDesc(trimmedToken)
                .stream()
                .filter(qr -> qr.getExpiresAt() == null || qr.getExpiresAt().isAfter(now))
                .toList();

        if (guestQrs.isEmpty()) {
            return 0;
        }

        for (QrCodeEntity qr : guestQrs) {
            qr.setUser(user);
            qr.setGuestIdentifier(null);
            qr.setExpiresAt(null);

            UrlShortenerEntity linkedUrl = qr.getShortUrl();
            if (linkedUrl != null && linkedUrl.getUser() == null) {
                linkedUrl.setUser(user);
                linkedUrl.setGuestIdentifier(null);
                linkedUrl.setExpiresAt(null);
            }
        }

        qrCodeGeneratorRepo.saveAll(guestQrs);
        return guestQrs.size();
    }

    @Transactional(readOnly = true)
    public List<QrCodeResponse> getQrCodesForUser(Principal principal) {
        UserEntity user = requireUser(principal);
        return qrCodeGeneratorRepo.findByUserOrderByCreatedAtDesc(user)
                .stream()
                .map(qrCodeGeneratorService::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<QrCodeResponse> getRecentQrCodesForUser(Principal principal) {
        UserEntity user = requireUser(principal);
        return qrCodeGeneratorRepo.findTop5ByUserOrderByCreatedAtDesc(user)
                .stream()
                .map(qrCodeGeneratorService::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<QrCodeResponse> getQrCodesForGuest(String guestToken) {
        if (guestToken == null || guestToken.isBlank()) {
            return List.of();
        }
        LocalDateTime now = LocalDateTime.now();
        return qrCodeGeneratorRepo.findByGuestIdentifierOrderByCreatedAtDesc(guestToken.trim())
                .stream()
                .filter(qr -> qr.getExpiresAt() == null || qr.getExpiresAt().isAfter(now))
                .map(qrCodeGeneratorService::toResponse)
                .toList();
    }

    private UserEntity requireUser(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new IllegalArgumentException("Authenticated user is required.");
        }
        String email = principal.getName().trim();
        return userRepo.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found with email: " + email));
    }
}