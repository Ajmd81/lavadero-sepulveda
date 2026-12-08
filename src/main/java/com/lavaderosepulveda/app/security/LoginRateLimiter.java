package com.lavaderosepulveda.app.security;

import io.github.bucket4j.*;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;

@Component
public class LoginRateLimiter {

    // Mapa acotado (LRU): como mucho MAX_ENTRADAS IPs en memoria, para que un
    // atacante no pueda agotar la memoria generando claves nuevas.
    private static final int MAX_ENTRADAS = 10_000;

    private final Map<String, Bucket> buckets = java.util.Collections.synchronizedMap(
            new java.util.LinkedHashMap<>(256, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Bucket> eldest) {
                    return size() > MAX_ENTRADAS;
                }
            });

    private Bucket crearBucket() {
        return Bucket.builder()
            // 5 intentos cada 15 minutos
            .addLimit(Bandwidth.classic(5, Refill.intervally(5, Duration.ofMinutes(15))))
            // Máximo 10 intentos por hora (segunda capa)
            .addLimit(Bandwidth.classic(10, Refill.intervally(10, Duration.ofHours(1))))
            .build();
    }

    public boolean intentoPermitido(String ip) {
        Bucket bucket = buckets.computeIfAbsent(ip, k -> crearBucket());
        return bucket.tryConsume(1);
    }

    public long segundosHastaReset(String ip) {
        Bucket bucket = buckets.get(ip);
        if (bucket == null) return 0;
        return bucket.getAvailableTokens() > 0 ? 0 :
            bucket.estimateAbilityToConsume(1).getNanosToWaitForRefill() / 1_000_000_000L;
    }
}