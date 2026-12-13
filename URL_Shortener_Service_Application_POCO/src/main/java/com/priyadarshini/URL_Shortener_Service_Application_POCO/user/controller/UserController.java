package com.priyadarshini.URL_Shortener_Service_Application_POCO.user.controller;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.security.JwtTokenProvider;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.dto.ForgotPasswordRequest;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.dto.ResetPasswordRequest;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.dto.UserProfileResponse;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.entity.UserEntity;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.service.PasswordResetService;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.user.service.UserService;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.security.Principal;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class UserController {

    private static final Logger log = LoggerFactory.getLogger(UserController.class);

    private final UserService userService;
    private final PasswordResetService passwordResetService;
    private final JwtTokenProvider jwtTokenProvider;

    private static final List<String> ALLOWED_IMAGE_TYPES = List.of(
            "image/jpeg", "image/png", "image/webp"
    );
    private static final long MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

    @Value("${app.cookie.cookieSecure}")
    private boolean cookieSecure;

    @Value("${app.cookie.cookieSameSite}")
    private String cookieSameSite;

    public UserController(UserService userService, PasswordResetService passwordResetService, JwtTokenProvider jwtTokenProvider) {
        this.userService = userService;
        this.passwordResetService = passwordResetService;
        this.jwtTokenProvider = jwtTokenProvider;
    }

    @PostMapping("/register")
    public ResponseEntity<?> registerUser(@RequestBody(required = false) Map<String, String> requestBody) {
        if (requestBody == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Request body is required."));
        }

        String name = requestBody.get("userName");
        String email = requestBody.get("email");
        String password = requestBody.get("password");

        try {
            String token = userService.registerUser(name, email, password);
            ResponseCookie cookie = buildJwtCookie(token);

            return ResponseEntity.ok()
                    .header(HttpHeaders.SET_COOKIE, cookie.toString())
                    .body(Map.of("message", "User registered successfully!"));
        } catch (IllegalArgumentException e) {
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid registration details.";
            return ResponseEntity.badRequest().body(Map.of("message", message));
        } catch (Exception e) {
            log.error("Unexpected error during user registration: {}", e.getMessage(), e);
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "An unexpected error occurred while signing you up.";
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("message", message));
        }
    }

    @PostMapping("/login")
    public ResponseEntity<?> loginUser(@RequestBody(required = false) Map<String, String> requestBody) {
        if (requestBody == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Request body is required."));
        }

        String email = requestBody.get("email");
        String password = requestBody.get("password");

        try {
            String token = userService.loginUser(email, password);
            ResponseCookie cookie = buildJwtCookie(token);

            return ResponseEntity.ok()
                    .header(HttpHeaders.SET_COOKIE, cookie.toString())
                    .body(Map.of("message", "Login successful!"));
        } catch (IllegalArgumentException e) {
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "Invalid email or password!";
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", message));
        } catch (Exception e) {
            log.error("Unexpected error during login: {}", e.getMessage(), e);
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "An unexpected error occurred while signing you in.";
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(Map.of("message", message));
        }
    }

    @PostMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadAvatar(
            @RequestParam("file") MultipartFile file,
            Principal principal) {
        if (!isAuthenticated(principal)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Unauthorized"));
        }
        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Please select an image file."));
        }
        if (file.getSize() > MAX_AVATAR_BYTES) {
            return ResponseEntity.badRequest().body(Map.of("message", "Image must be 2 MB or smaller."));
        }

        String contentType = file.getContentType();
        if (contentType == null || !ALLOWED_IMAGE_TYPES.contains(contentType.toLowerCase())) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Only JPEG, PNG, and WebP images are allowed."));
        }

        try {
            UserEntity user = userService.getUser(principal);
            user.setAvatarData(file.getBytes());
            user.setAvatarContentType(contentType.toLowerCase());
            userService.saveUser(user);

            return ResponseEntity.ok(Map.of(
                    "message", "Avatar updated successfully!",
                    "avatarUrl", "/api/auth/avatar"
            ));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (IOException e) {
            log.error("Failed to read uploaded avatar file: {}", e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to read uploaded image."));
        } catch (Exception e) {
            log.error("Failed to save avatar: {}", e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to save avatar."));
        }
    }

    @GetMapping("/avatar")
    public ResponseEntity<?> getAvatar(Principal principal) {
        if (!isAuthenticated(principal)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        try {
            UserEntity user = userService.getUser(principal);
            if (user == null || user.getAvatarData() == null || user.getAvatarData().length == 0) {
                return ResponseEntity.notFound().build();
            }

            MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
            if (user.getAvatarContentType() != null && !user.getAvatarContentType().isBlank()) {
                try {
                    mediaType = MediaType.parseMediaType(user.getAvatarContentType().trim());
                } catch (Exception ignored) {
                    mediaType = MediaType.APPLICATION_OCTET_STREAM;
                }
            }

            return ResponseEntity.ok()
                    .contentType(mediaType)
                    .cacheControl(CacheControl.noCache())
                    .body(user.getAvatarData());
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        } catch (Exception e) {
            log.error("Failed to fetch avatar: {}", e.getMessage(), e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }

    @GetMapping("/profile")
    public ResponseEntity<?> getUserDetails(Principal principal) {
        if (!isAuthenticated(principal)) {
            return ResponseEntity.ok(
                    new UserProfileResponse(null, "guest", null, null, false)
            );
        }

        try {
            UserEntity user = userService.getUser(principal);
            byte[] avatarBytes = user.getAvatarData();
            boolean hasAvatar = avatarBytes != null && avatarBytes.length > 0;
            String avatarUrl = hasAvatar ? "/api/auth/avatar" : null;

            UserProfileResponse profile = new UserProfileResponse(
                    user.getId(),
                    user.getUserName(),
                    user.getEmail(),
                    avatarUrl,
                    hasAvatar
            );
            return ResponseEntity.ok(profile);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.ok(
                    new UserProfileResponse(null, "guest", null, null, false)
            );
        } catch (Exception e) {
            log.error("Failed to fetch user profile: {}", e.getMessage(), e);
            String message = (e.getMessage() != null && !e.getMessage().isBlank())
                    ? e.getMessage()
                    : "An unexpected error occurred while fetching user details.";
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", message));
        }
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logoutUser(@RequestBody(required = false) Map<String, String> requestBody) {
        ResponseCookie clearedCookie = ResponseCookie.from("JWT_TOKEN", "")
                .httpOnly(true)
                .secure(cookieSecure) // set to true in production over HTTPS
                .path("/")
                .maxAge(Duration.ZERO)
                .sameSite(cookieSameSite)
                .build();

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, clearedCookie.toString())
                .body(Map.of("message", "Logged out successfully!"));
    }

    private ResponseCookie buildJwtCookie(String token) {
        return ResponseCookie.from("JWT_TOKEN", token)
                .httpOnly(true)
                .secure(cookieSecure)
                .path("/")
                .maxAge(Duration.ofHours(24))
                .sameSite(cookieSameSite)
                .build();
    }

    private boolean isAuthenticated(Principal principal) {
        return principal != null && principal.getName() != null && !principal.getName().isBlank();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request) {
        passwordResetService.sendResetLink(request.email());
        return ResponseEntity.ok(
                Map.of("message", "If an account exists for that email, a reset link has been sent.")
        );
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request) {
        passwordResetService.resetPassword(request.token(), request.newPassword());
        return ResponseEntity.ok(Map.of("message", "Password has been reset successfully."));
    }
}