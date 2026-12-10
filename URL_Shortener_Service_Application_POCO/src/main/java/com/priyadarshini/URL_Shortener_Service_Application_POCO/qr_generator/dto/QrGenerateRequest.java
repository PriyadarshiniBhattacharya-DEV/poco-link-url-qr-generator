package com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.dto;

public record QrGenerateRequest(
        String url,
        String guestIdentifier
) {}