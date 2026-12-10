package com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity;

import com.fasterxml.jackson.annotation.JsonBackReference;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table (name = "urls")
public class UrlShortenerEntity {

    @Getter
    @Setter
    @Id
    @GeneratedValue (strategy = GenerationType.IDENTITY)
    private Long id;

    @Getter
    @Setter
    @Column (name="original_url", nullable = false, length = 2048)
    private String originalUrl;

    @Getter
    @Setter
    @Column (name ="short_code", nullable = false, unique = true)
    private String shortCode;

    @Getter @Setter
    @OneToOne(cascade = {CascadeType.PERSIST, CascadeType.MERGE}, fetch = FetchType.LAZY)
    @JoinColumn(name = "qr_code_id", referencedColumnName = "id")
    private QrCodeEntity qrCode;

    @Getter
    @Column (name ="created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Getter
    @Setter
    @Column (name ="expires_at", nullable = true)
    private LocalDateTime expiresAt;

    @Getter
    @Setter
    @ManyToOne (fetch = FetchType.LAZY)
    @JoinColumn (name = "user_id", nullable = true)
    @JsonBackReference
    private UserEntity user;

    @Column(name = "guest_identifier", nullable = true)
    @Getter @Setter
    private String guestIdentifier;

    public UrlShortenerEntity(){}
    public UrlShortenerEntity(String originalUrl, String shortCode, UserEntity user, String guestIdentifier) {
        this.originalUrl = originalUrl;
        this.shortCode = shortCode;
        this.user = user;
        this.guestIdentifier = guestIdentifier;
    }

    @PrePersist
    protected void onCreate(){
        this.createdAt = LocalDateTime.now();

    }

}
