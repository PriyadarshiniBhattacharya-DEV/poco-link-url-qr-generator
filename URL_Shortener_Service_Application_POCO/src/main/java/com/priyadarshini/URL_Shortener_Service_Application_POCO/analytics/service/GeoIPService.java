package com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.service;

import com.maxmind.geoip2.DatabaseReader;
import com.maxmind.geoip2.model.CountryResponse;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.InputStream;
import java.net.InetAddress;
import java.util.Set;

@Service
public class GeoIPService {

    private static final Logger log = LoggerFactory.getLogger(GeoIPService.class);
    private static final Set<String> LOCAL_IPS = Set.of(
            "127.0.0.1", "0:0:0:0:0:0:0:1", "::1", "::ffff:127.0.0.1", "localhost", "unknown"
    );

    private DatabaseReader dbReader;

    @PostConstruct
    public void init() {
        ClassPathResource resource = new ClassPathResource("GeoLite2-Country.mmdb");
        if (!resource.exists()) {
            log.warn("GeoLite2-Country.mmdb not found on classpath. Country resolution will default to Unknown.");
            return;
        }
        try (InputStream inputStream = resource.getInputStream()) {
            dbReader = new DatabaseReader.Builder(inputStream).build();
            log.info("Loaded MaxMind GeoLite2-Country database successfully.");
        } catch (Exception e) {
            log.warn("Failed to initialize GeoIP database reader: {}", e.getMessage());
            dbReader = null;
        }
    }

    @PreDestroy
    public void destroy() {
        if (dbReader != null) {
            try {
                dbReader.close();
            } catch (Exception e) {
                log.debug("Failed to close GeoIP DatabaseReader: {}", e.getMessage());
            }
        }
    }

    public String resolveCountry(String ipAddress) {
        if (ipAddress == null || ipAddress.isBlank() || dbReader == null) {
            return "Unknown";
        }

        String normalizedIp = ipAddress.trim();
        if (normalizedIp.startsWith("::ffff:")) {
            normalizedIp = normalizedIp.substring(7);
        }

        if (LOCAL_IPS.contains(normalizedIp.toLowerCase())) {
            return "Localhost/Unknown";
        }

        try {
            InetAddress address = InetAddress.getByName(normalizedIp);
            if (address.isLoopbackAddress() || address.isSiteLocalAddress() || address.isAnyLocalAddress()) {
                return "Localhost/Unknown";
            }

            CountryResponse response = dbReader.country(address);
            String countryName = (response != null && response.getCountry() != null)
                    ? response.getCountry().getName()
                    : null;
            return (countryName != null && !countryName.isBlank()) ? countryName : "Unknown";
        } catch (Exception e) {
            return "Unknown";
        }
    }
}