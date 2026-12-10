package com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity;

import com.fasterxml.jackson.annotation.JsonBackReference;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "qr_codes")
public class QrCodeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Getter @Setter
    private Long id;

    @Getter @Setter
    @Column(name = "target_url", nullable = false, length = 2048)
    private String targetUrl;

    @Getter
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Getter @Setter
    @Lob
    @Column(name = "qr_image_data", columnDefinition = "MEDIUMBLOB", nullable = false)
    private byte[] qrImageData;

    @Getter
    @Column(name = "content_type", nullable = false)
    private String contentType = "image/png";

    @Getter @Setter
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    @JsonBackReference
    private UserEntity user;

    @Getter @Setter
    @Column(name = "guest_identifier")
    private String guestIdentifier;

    @Getter @Setter
    @OneToOne(mappedBy = "qrCode", fetch = FetchType.LAZY)
    private UrlShortenerEntity shortUrl;

    @Getter @Setter
    @Column(name = "expires_at")
    private LocalDateTime expiresAt;

    public QrCodeEntity() {}

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }
}