package com.lavaderosepulveda.app.security;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.Refill;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Rate limiter específico para el formulario público de reservas.
 * Límites más permisivos que el login pero suficientes para bloquear bots.
 *
 * El mapa está acotado (LRU): como mucho MAX_ENTRADAS claves en memoria.
 * Sin este tope, cada IP distinta (o cada IP falsificada) crea un bucket
 * que nunca se borra y la memoria crece sin límite.
 */
@Component
public class CitaRateLimiter {

    private static final int MAX_ENTRADAS = 10_000;

    private final Map<String, Bucket> buckets = Collections.synchronizedMap(
            new LinkedHashMap<>(256, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Bucket> eldest) {
                    return size() > MAX_ENTRADAS;
                }
            });

    private Bucket crearBucket() {
        return Bucket.builder()
                // Máximo 5 reservas por hora por clave — más que suficiente para un cliente real
                .addLimit(Bandwidth.classic(5, Refill.intervally(5, Duration.ofHours(1))))
                // Máximo 2 reservas en 5 minutos — frena ráfagas de bots
                .addLimit(Bandwidth.classic(2, Refill.intervally(2, Duration.ofMinutes(5))))
                .build();
    }

    /**
     * @param clave IP real del cliente (o teléfono normalizado, si se quiere limitar también por número)
     */
    public boolean intentoPermitido(String clave) {
        Bucket bucket = buckets.computeIfAbsent(clave, k -> crearBucket());
        return bucket.tryConsume(1);
    }

    public long segundosHastaReset(String clave) {
        Bucket bucket = buckets.get(clave);
        if (bucket == null) return 0;
        long nanos = bucket.estimateAbilityToConsume(1).getNanosToWaitForRefill();
        // Redondeo hacia arriba para no devolver 0 cuando aún queda menos de un segundo
        return (nanos + 999_999_999L) / 1_000_000_000L;
    }
}