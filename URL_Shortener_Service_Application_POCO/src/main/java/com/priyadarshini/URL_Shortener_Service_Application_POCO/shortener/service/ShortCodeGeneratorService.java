package com.priyadarshini.URL_Shortener_Service_Application_POCO.shortener.service;

import org.springframework.stereotype.Service;

import java.security.SecureRandom;

@Service
public class ShortCodeGeneratorService {

    private static final String allowed_chars = "qwertyuiopasdfghjklzxcvbnmQWERTYUIOPASDFGHJKLZXCVBNM0123456789";
    private static final Integer code_length = 8;
    private final SecureRandom secureRandom = new SecureRandom();

    public String generateShortCode() {
        StringBuilder sb = new StringBuilder(code_length);
        for (int i = 0; i < code_length; i++) {
            int randomIndex = secureRandom.nextInt(allowed_chars.length());
            sb.append(allowed_chars.charAt(randomIndex));
        }
        return sb.toString();
    }

}
