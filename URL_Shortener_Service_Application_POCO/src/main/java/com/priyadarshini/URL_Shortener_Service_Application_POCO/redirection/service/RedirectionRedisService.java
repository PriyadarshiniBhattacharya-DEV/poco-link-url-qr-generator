package com.priyadarshini.URL_Shortener_Service_Application_POCO.redirection.service;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;

@Service
public class RedirectionRedisService {

    private final StringRedisTemplate redisTemplate;

    private static final Duration CACHE_TTL = Duration.ofHours(72);
    private static final String CACHE_PREFIX = "short_code:";

    public RedirectionRedisService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    public String getCachedUrl(String shortCode) {
        String normalizedCode = requireNonBlank(shortCode, "Short code");
        try {
            return redisTemplate.opsForValue().get(CACHE_PREFIX + normalizedCode);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to read cached URL for code: " + normalizedCode, e);
        }
    }

    public void cacheUrl(String shortCode, String originalUrl) {
        String normalizedCode = requireNonBlank(shortCode, "Short code");
        if (originalUrl == null || originalUrl.isBlank()) {
            throw new IllegalArgumentException("Original URL must not be blank.");
        }
        try {
            redisTemplate.opsForValue().set(CACHE_PREFIX + normalizedCode, originalUrl.trim(), CACHE_TTL);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to cache URL for code: " + normalizedCode, e);
        }
    }

    public void evictUrl(String shortCode) {
        String normalizedCode = requireNonBlank(shortCode, "Short code");
        try {
            redisTemplate.delete(CACHE_PREFIX + normalizedCode);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to evict cached URL for code: " + normalizedCode, e);
        }
    }

    private String requireNonBlank(String value, String fieldName) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(fieldName + " must not be blank.");
        }
        return value.trim();
    }
}