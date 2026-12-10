package com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.PasswordResetToken;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Long> {

    Optional<PasswordResetToken> findByTokenHash(String tokenHash);

    void deleteByUserId(Long userId);
}
