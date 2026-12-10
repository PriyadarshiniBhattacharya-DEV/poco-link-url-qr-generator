package com.priyadarshini.URL_Shortener_Service_Application_POCO.qr_generator.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "app.qr")
public class QrProperties {

    /**
     * Base URL embedded inside generated QR images.
     * Falls back to app.base-url if left blank.
     */
    private String scanBaseUrl;

    public String getScanBaseUrl() {
        return scanBaseUrl;
    }

    public void setScanBaseUrl(String scanBaseUrl) {
        this.scanBaseUrl = scanBaseUrl;
    }
}