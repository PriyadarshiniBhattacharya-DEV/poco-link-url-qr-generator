package com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.dto;

import java.time.LocalDateTime;

public record ShortUrlResponse(
        Long id,
        String originalUrl,
        String shortCode,
        String shortUrl,
        Long qrCodeId,
        LocalDateTime createdAt,
        LocalDateTime expiresAt
) {}