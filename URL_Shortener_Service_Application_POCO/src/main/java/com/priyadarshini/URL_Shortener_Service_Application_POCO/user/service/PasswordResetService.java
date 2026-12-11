package com.priyadarshini.URL_Shortener_Service_Application_POCO.user.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.PasswordResetToken;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository.PasswordResetTokenRepository;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository.UserRepo;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;

@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final Duration TOKEN_TTL = Duration.ofMinutes(20);
    private static final int MIN_PASSWORD_LENGTH = 8;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepo userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final JavaMailSender mailSender;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.frontend.reset-url}")
    private String resetUrlBase;

    @Value("${app.mail.from:${spring.mail.username}}")
    private String fromAddress;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    @Value("${spring.mail.password:}")
    private String mailPassword;

    @Value("${app.mail.password-reset.dev-log-link:false}")
    private boolean devLogLink;

    public PasswordResetService(
            UserRepo userRepository,
            PasswordResetTokenRepository tokenRepository,
            JavaMailSender mailSender,
            PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.mailSender = mailSender;
        this.passwordEncoder = passwordEncoder;
    }

    @PostConstruct
    void validateMailConfiguration() {
        if (resetUrlBase == null || resetUrlBase.isBlank()) {
            throw new IllegalStateException("app.frontend.reset-url must be configured");
        }
        if (!devLogLink && (mailUsername.isBlank() || mailPassword.isBlank())) {
            throw new IllegalStateException(
                    "MAIL_USERNAME and MAIL_APP_PASSWORD must be configured when dev-log-link is false"
            );
        }
    }

    @Transactional
    public void sendResetLink(String rawEmail) {
        if (rawEmail == null || rawEmail.isBlank()) {
            return;
        }
        String normalizedEmail = rawEmail.trim().toLowerCase();

        userRepository.findByEmail(normalizedEmail).ifPresent(user -> {
            tokenRepository.deleteByUserId(user.getId());

            String rawToken = generateSecureToken();
            PasswordResetToken resetToken = new PasswordResetToken();
            resetToken.setUserId(user.getId());
            resetToken.setTokenHash(sha256(rawToken));
            resetToken.setExpiresAt(Instant.now().plus(TOKEN_TTL));
            tokenRepository.save(resetToken);

            String separator = resetUrlBase.contains("?") ? "&" : "?";
            String resetLink = resetUrlBase + separator + "token=" + rawToken;

            if (devLogLink) {
                log.info("[DEV FALLBACK] Password reset link generated for userId={}", user.getId());
                return;
            }

            sendEmailAsync(user.getEmail(), resetLink);
        });
    }

    @Async
    public void sendEmailAsync(String recipientEmail, String resetLink) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromAddress);
            message.setTo(recipientEmail);
            message.setSubject("Reset your POCO-LINK password");
            message.setText(
                    "We received a request to reset your password.\n\n"
                            + "Click the link below to set a new password (valid for 20 minutes):\n"
                            + resetLink
                            + "\n\nIf you didn't request this, you can safely ignore this email."
            );
            mailSender.send(message);
        } catch (MailException ex) {
            log.error("Failed to send password reset email: {}", ex.getMessage(), ex);
        }
    }

    @Transactional
    public void resetPassword(String rawToken, String newPassword) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new IllegalArgumentException("Invalid or expired reset token");
        }
        if (newPassword == null || newPassword.isBlank() || newPassword.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalArgumentException("Password must be at least " + MIN_PASSWORD_LENGTH + " characters");
        }

        PasswordResetToken record = tokenRepository
                .findByTokenHash(sha256(rawToken.trim()))
                .orElseThrow(() -> new IllegalArgumentException("Invalid or expired reset token"));

        Instant now = Instant.now();
        if (record.getUsedAt() != null || now.isAfter(record.getExpiresAt())) {
            throw new IllegalArgumentException("Invalid or expired reset token");
        }

        UserEntity user = userRepository.findById(record.getUserId())
                .orElseThrow(() -> new IllegalArgumentException("User account not found"));

        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        record.setUsedAt(now);
        tokenRepository.save(record);
    }

    private String generateSecureToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String sha256(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Failed to hash reset token", e);
        }
    }
}