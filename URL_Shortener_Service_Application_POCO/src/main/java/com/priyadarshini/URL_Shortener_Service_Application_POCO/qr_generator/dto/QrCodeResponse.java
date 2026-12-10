package com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.dto;

import java.time.LocalDateTime;

public record QrCodeResponse(
        Long id,
        String targetUrl,
        String imageUrl,
        Long shortUrlId,
        LocalDateTime createdAt,
        LocalDateTime expiresAt
) {}