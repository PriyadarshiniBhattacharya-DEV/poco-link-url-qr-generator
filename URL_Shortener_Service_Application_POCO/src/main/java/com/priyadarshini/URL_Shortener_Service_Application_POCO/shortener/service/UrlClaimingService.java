package com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.repository.UrlShortenerRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository.UserRepo;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.Principal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class UrlClaimingService {

    private final UserRepo userRepository;
    private final UrlShortenerRepo urlRepository;

    public UrlClaimingService(UserRepo userRepository, UrlShortenerRepo urlRepository) {
        this.userRepository = userRepository;
        this.urlRepository = urlRepository;
    }

    @Transactional
    public int claimGuestUrls(String guestToken, Principal principal) {
        UserEntity user = resolveAuthenticatedUser(principal);
        if (guestToken == null || guestToken.isBlank()) {
            throw new IllegalArgumentException("Guest token is required.");
        }

        String trimmedToken = guestToken.trim();
        LocalDateTime now = LocalDateTime.now();

        List<UrlShortenerEntity> guestUrls = urlRepository.findByGuestIdentifier(trimmedToken)
                .orElseGet(List::of)
                .stream()
                .filter(u -> u.getExpiresAt() == null || u.getExpiresAt().isAfter(now))
                .toList();

        if (guestUrls.isEmpty()) {
            return 0;
        }

        Set<String> existingUserUrls = urlRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(UrlShortenerEntity::getOriginalUrl)
                .collect(Collectors.toSet());

        int claimed = 0;
        for (UrlShortenerEntity url : guestUrls) {
            if (existingUserUrls.contains(url.getOriginalUrl())) {
                // Unlink duplicate guest entry so it doesn't duplicate the user's existing link
                url.setGuestIdentifier(null);
                url.setExpiresAt(now);
                urlRepository.save(url);
                continue;
            }

            url.setUser(user);
            url.setGuestIdentifier(null);
            url.setExpiresAt(null);
            urlRepository.save(url);
            existingUserUrls.add(url.getOriginalUrl());
            claimed++;

            if (user.getUrls() != null && !user.getUrls().contains(url)) {
                user.getUrls().add(url);
            }
        }

        return claimed;
    }

    public List<UrlShortenerEntity> getUrlsForUser(Principal principal) {
        UserEntity user = resolveAuthenticatedUser(principal);
        return urlRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
    }

    public List<UrlShortenerEntity> getRecentUrlsForUser(Principal principal) {
        UserEntity user = resolveAuthenticatedUser(principal);
        return urlRepository.findTop5ByUserIdOrderByCreatedAtDesc(user.getId());
    }

    private UserEntity resolveAuthenticatedUser(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new IllegalArgumentException("Authenticated user is required.");
        }
        String email = principal.getName().trim();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found with email: " + email));
    }
}