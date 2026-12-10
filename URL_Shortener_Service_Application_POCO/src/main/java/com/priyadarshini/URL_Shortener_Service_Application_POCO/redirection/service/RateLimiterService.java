package com.priyadarshini.URL_Shortener_Service_Application_POCO.redirection.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;

@Service
public class RateLimiterService {

    private static final Logger log = LoggerFactory.getLogger(RateLimiterService.class);

    private final StringRedisTemplate redisTemplate;

    private static final long MAX_REQUESTS = 60;
    private static final Duration WINDOW_SIZE = Duration.ofMinutes(1);
    private static final String RATE_LIMIT_PREFIX = "rate_limit:";

    // Atomically increments key and sets TTL on creation or if TTL is missing (-1)
    private static final String INCREMENT_WITH_TTL_LUA =
            "local current = redis.call('INCR', KEYS[1]); " +
                    "if current == 1 or redis.call('TTL', KEYS[1]) < 0 then " +
                    "  redis.call('EXPIRE', KEYS[1], ARGV[1]); " +
                    "end; " +
                    "return current;";

    private static final DefaultRedisScript<Long> RATE_LIMIT_SCRIPT = createScript();

    public RateLimiterService(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    private static DefaultRedisScript<Long> createScript() {
        DefaultRedisScript<Long> script = new DefaultRedisScript<>();
        script.setScriptText(INCREMENT_WITH_TTL_LUA);
        script.setResultType(Long.class);
        return script;
    }

    public boolean isAllowed(String clientIp) {
        if (clientIp == null || clientIp.isBlank()) {
            return true;
        }

        String normalizedIp = clientIp.trim();
        if (normalizedIp.length() > 100) {
            normalizedIp = normalizedIp.substring(0, 100);
        }

        String key = RATE_LIMIT_PREFIX + normalizedIp;
        long ttlSeconds = Math.max(1L, WINDOW_SIZE.toSeconds());

        try {
            Long currentCount = redisTemplate.execute(
                    RATE_LIMIT_SCRIPT,
                    List.of(key),
                    String.valueOf(ttlSeconds)
            );
            if (currentCount == null) {
                return true;
            }
            return currentCount <= MAX_REQUESTS;
        } catch (Exception ex) {
            // Fail open so Redis outages do not block legitimate redirects
            log.debug("Rate limiter Redis error for key '{}': {}", key, ex.getMessage());
            return true;
        }
    }
}