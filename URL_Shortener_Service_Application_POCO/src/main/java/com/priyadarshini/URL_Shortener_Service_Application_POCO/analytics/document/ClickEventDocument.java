package com.priyadarshini.URL_Shortener_Service_Application_POCO.analytics.document;

import lombok.Getter;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "click_events")
public class ClickEventDocument {

    @Id
    private String id;

    @Getter
    @Setter
    private String shortCode;

    @Getter
    @Setter
    private Long qrId;

    @Getter
    @Setter
    private String source; // "LINK" or "QR"

    @Getter
    @Setter
    private String clickedAt;

    @Getter
    @Setter
    private String ipAddress;

    @Getter
    @Setter
    private String userAgent;

    @Getter
    @Setter
    private String referer;

    @Getter
    @Setter
    private String country;

    public ClickEventDocument() {
        this.source = "LINK";
    }

    public ClickEventDocument(String shortCode, String clickedAt, String ipAddress, String userAgent, String referer, String country) {
        this.shortCode = shortCode;
        this.source = "LINK";
        this.clickedAt = clickedAt;
        this.ipAddress = ipAddress;
        this.userAgent = userAgent;
        this.referer = referer;
        this.country = country;
    }

    public ClickEventDocument(Long qrId, String shortCode, String source, String clickedAt, String ipAddress, String userAgent, String referer, String country) {
        this.qrId = qrId;
        this.shortCode = shortCode;
        this.source = (source != null && !source.isBlank()) ? source : "QR";
        this.clickedAt = clickedAt;
        this.ipAddress = ipAddress;
        this.userAgent = userAgent;
        this.referer = referer;
        this.country = country;
    }
}