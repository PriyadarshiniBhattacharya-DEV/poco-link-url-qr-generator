package com.priyadarshini.URL_Shortener_Service_Application_POCO.user.service;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.security.JwtTokenProvider;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.repository.UserRepo;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.Principal;
import java.util.Locale;

@Service
public class UserService {

    private final UserRepo userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;

    public UserService(
            UserRepo userRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
    }

    @Transactional
    public String registerUser(String userName, String email, String rawPassword) {
        if (userName == null || userName.isBlank()) {
            throw new IllegalArgumentException("Username is required.");
        }
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Email is required.");
        }
        if (rawPassword == null || rawPassword.isBlank()) {
            throw new IllegalArgumentException("Password is required.");
        }

        String normalizedUserName = userName.trim();
        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);

        if (userRepository.findByUserName(normalizedUserName).isPresent()) {
            throw new IllegalArgumentException("User name is already in use!");
        }

        if (userRepository.findByEmail(normalizedEmail).isPresent()) {
            throw new IllegalArgumentException("Email is already in use!");
        }

        String hashedPassword = passwordEncoder.encode(rawPassword);

        UserEntity newUser = new UserEntity(normalizedUserName, normalizedEmail, hashedPassword);
        userRepository.save(newUser);

        return jwtTokenProvider.generateToken(normalizedEmail);
    }

    @Transactional(readOnly = true)
    public String loginUser(String email, String rawPassword) {
        if (email == null || email.isBlank() || rawPassword == null || rawPassword.isEmpty()) {
            throw new IllegalArgumentException("Invalid email or password!");
        }

        String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
        UserEntity user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password!"));

        if (user.getPassword() == null || !passwordEncoder.matches(rawPassword, user.getPassword())) {
            throw new IllegalArgumentException("Invalid email or password!");
        }

        return jwtTokenProvider.generateToken(user.getEmail());
    }

    @Transactional(readOnly = true)
    public UserEntity getUser(Principal principal) {
        if (principal == null || principal.getName() == null || principal.getName().isBlank()) {
            throw new IllegalArgumentException("Authenticated user is required.");
        }
        String normalizedEmail = principal.getName().trim().toLowerCase(Locale.ROOT);
        return userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new IllegalArgumentException("Invalid user!"));
    }

    @Transactional
    public void saveUser(UserEntity user) {
        if (user == null) {
            throw new IllegalArgumentException("User cannot be null");
        }
        userRepository.save(user);
    }
}