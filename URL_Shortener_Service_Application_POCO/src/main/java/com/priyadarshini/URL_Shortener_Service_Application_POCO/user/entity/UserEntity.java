package com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity;

import com.fasterxml.jackson.annotation.JsonManagedReference;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table (name = "users")
public class UserEntity {

    @Setter
    @Getter
    @Id
    @GeneratedValue (strategy = GenerationType.IDENTITY)
    private Long id;

    @Setter
    @Getter
    @Column (name = "user_name", nullable = false, unique = true)
    private String userName;

    @Setter
    @Getter
    @Lob
    @Column(name = "avatar_data", columnDefinition = "LONGBLOB")
    private byte[] avatarData;

    @Setter
    @Getter
    @Column(name = "avatar_content_type")
    private String avatarContentType;

    @Setter
    @Getter
    @Column (nullable = false, unique = true)
    private String email;

    @Setter
    @Getter
    @Column (nullable = false)
    private String password;

    @Getter
    @Column (name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Setter
    @Getter
    @OneToMany (mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    @JsonManagedReference
    private List<UrlShortenerEntity> urls = new ArrayList<>();

    @Setter
    @Getter
    @OneToMany (mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    @JsonManagedReference
    private List<UrlShortenerEntity> qrCodes = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
    }

    public UserEntity() {
    }

    public UserEntity(String userName, String email, String password) {
        this.userName = userName;
        this.email = email;
        this.password = password;
    }
}
