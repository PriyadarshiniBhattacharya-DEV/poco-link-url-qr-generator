package com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.repository;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.entity.UrlShortenerEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface UrlShortenerRepo extends JpaRepository<UrlShortenerEntity, Long> {

    Optional<UrlShortenerEntity>findByShortCode(String shortCode);

    List<UrlShortenerEntity>findByUserIdOrderByCreatedAtDesc(Long id);

    List<UrlShortenerEntity> findTop5ByUserIdOrderByCreatedAtDesc(Long id);

    boolean existsByShortCode(String shortCode);

    Optional<UrlShortenerEntity> findByOriginalUrl(String originalUrl);

    Optional<List<UrlShortenerEntity>> findByGuestIdentifier(String guestIdentifier);

    /*@Query("DELETE FROM UrlShortenerEntity e WHERE (e.expiresAt < :currentDate OR e.expiresAt IS NULL) AND e.user IS NULL")
    long deleteExpiredGuestEvents(@Param("currentDate") LocalDateTime currentDate);*/

    @Query("SELECT e FROM UrlShortenerEntity e WHERE (e.expiresAt < :currentDate OR e.expiresAt IS NULL) AND e.user IS NULL")
    List<UrlShortenerEntity> findExpiredGuestLinks(@Param("currentDate") LocalDateTime currentDate);

    List<UrlShortenerEntity> findAllByOriginalUrl(String normalizedUrl);

    Optional<UrlShortenerEntity> findByQrCodeId(Long id);
}
