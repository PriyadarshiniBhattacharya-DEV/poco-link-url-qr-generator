package com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRepo extends JpaRepository<UserEntity, Long> {
    Optional<UserEntity>findByEmail(String email);
    Optional<UserEntity>findByUserName(String userName);
}
