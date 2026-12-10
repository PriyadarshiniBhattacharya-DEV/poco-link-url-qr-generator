package com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.repository;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.entity.QrCodeEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface QrCodeGeneratorRepo extends JpaRepository<QrCodeEntity, Long> {

    List<QrCodeEntity> findByUserOrderByCreatedAtDesc(UserEntity user);

    List<QrCodeEntity> findTop5ByUserOrderByCreatedAtDesc(UserEntity user);

    List<QrCodeEntity> findByGuestIdentifierOrderByCreatedAtDesc(String guestIdentifier);

    Optional<QrCodeEntity> findByShortUrl_Id(Long shortUrlId);

    @Query("SELECT q FROM QrCodeEntity q WHERE (q.expiresAt < :currentDate OR q.expiresAt IS NULL) AND q.user IS NULL")
    List<QrCodeEntity> findExpiredGuestQrCodes(@Param("currentDate") LocalDateTime currentDate);

    Optional<QrCodeEntity> findFirstByUser_IdAndTargetUrlOrderByCreatedAtDesc(Long userId, String targetUrl);
    Optional<QrCodeEntity> findFirstByGuestIdentifierAndTargetUrlOrderByCreatedAtDesc(String guestIdentifier, String targetUrl);
}