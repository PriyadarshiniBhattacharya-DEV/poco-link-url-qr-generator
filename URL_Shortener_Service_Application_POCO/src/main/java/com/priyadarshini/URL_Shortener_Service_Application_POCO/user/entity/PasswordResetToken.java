package com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(
        name = "password_reset_tokens",
        indexes = {
                @Index(name = "idx_password_reset_token_hash", columnList = "token_hash"),
                @Index(name = "idx_password_reset_user_id", columnList = "user_id")
        }
)
public class PasswordResetToken {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Getter
    private Long id;

    @Setter @Getter
    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Setter @Getter
    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Getter @Setter
    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Setter @Getter
    @Column(name = "used_at")
    private Instant usedAt;

    @Getter
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

}