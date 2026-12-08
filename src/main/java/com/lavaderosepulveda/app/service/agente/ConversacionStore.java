package com.lavaderosepulveda.app.service.agente;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Historial de conversaciones del agente en memoria.
 * - Caduca a los 30 minutos sin actividad.
 * - Como mucho MAX_SESIONES a la vez (LRU), para no agotar memoria.
 * Railway corre con 1 réplica, así que memoria local es suficiente.
 * Si se reinicia el servicio, las conversaciones empiezan de cero (aceptable).
 */
@Component
public class ConversacionStore {

    private static final int MAX_SESIONES = 2_000;
    private static final Duration TTL = Duration.ofMinutes(30);

    private final Map<String, Conversacion> sesiones = Collections.synchronizedMap(
            new LinkedHashMap<>(256, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, Conversacion> eldest) {
                    return size() > MAX_SESIONES;
                }
            });

    public Conversacion obtener(String sessionId) {
        synchronized (sesiones) {
            Conversacion c = sesiones.get(sessionId);
            if (c == null || c.caducada()) {
                c = new Conversacion();
                sesiones.put(sessionId, c);
            }
            c.tocar();
            return c;
        }
    }

    @Scheduled(fixedDelay = 10 * 60 * 1000)
    public void limpiarCaducadas() {
        synchronized (sesiones) {
            sesiones.values().removeIf(Conversacion::caducada);
        }
    }

    public static class Conversacion {
        private final List<JsonNode> mensajes = new ArrayList<>();
        private Instant ultimoAcceso = Instant.now();
        private int reservasCreadas = 0;

        public List<JsonNode> getMensajes() { return mensajes; }
        public int getReservasCreadas()     { return reservasCreadas; }
        public void sumarReserva()          { reservasCreadas++; }

        void tocar()      { ultimoAcceso = Instant.now(); }
        boolean caducada() { return Instant.now().isAfter(ultimoAcceso.plus(TTL)); }
    }
}
