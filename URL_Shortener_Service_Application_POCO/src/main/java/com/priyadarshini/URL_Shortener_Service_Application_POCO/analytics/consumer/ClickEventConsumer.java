package com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.consumer;

import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.document.ClickEventDocument;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.repository.ClickEventRepo;
import com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.service.GeoIPService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

@Component
public class ClickEventConsumer {

    private static final Logger log = LoggerFactory.getLogger(ClickEventConsumer.class);

    private final ClickEventRepo clickEventRepo;
    private final GeoIPService geoIpService;

    public ClickEventConsumer(
            ClickEventRepo clickEventRepo,
            GeoIPService geoIpService) {
        this.clickEventRepo = clickEventRepo;
        this.geoIpService = geoIpService;
    }

    @Async
    @EventListener
    public void handleClickEvent(ClickEventDocument eventDocument) {
        if (eventDocument == null) {
            log.warn("Received null ClickEventDocument; skipping analytics persistence.");
            return;
        }

        try {
            String ip = eventDocument.getIpAddress();
            String country = (ip != null && !ip.isBlank())
                    ? geoIpService.resolveCountry(ip.trim())
                    : "Unknown";

            if (country == null || country.isBlank()) {
                country = "Unknown";
            }

            eventDocument.setCountry(country);
            clickEventRepo.save(eventDocument);
        } catch (Exception e) {
            log.error(
                    "Failed to save click event to MongoDB (shortCode={}, qrId={}, ip={}): {}",
                    eventDocument.getShortCode(),
                    eventDocument.getQrId(),
                    eventDocument.getIpAddress(),
                    e.getMessage(),
                    e
            );
        }
    }
}