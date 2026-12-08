package com.lavaderosepulveda.app.controller.api;

import com.lavaderosepulveda.app.dto.chatbot.ChatbotOption;
import com.lavaderosepulveda.app.dto.chatbot.ChatbotRequest;
import com.lavaderosepulveda.app.dto.chatbot.ChatbotResponse;
import com.lavaderosepulveda.app.security.ChatbotRateLimiter;
import com.lavaderosepulveda.app.security.ClientIpResolver;
import com.lavaderosepulveda.app.service.agente.AgenteIaService;
import com.lavaderosepulveda.app.service.chatbot.ChatbotService;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Chat público de la web.
 * - Si hay API key de Anthropic configurada → responde el agente IA.
 * - Si no la hay, o la IA falla → responde el chatbot clásico por intenciones (fallback).
 */
@RestController
@RequestMapping("/api/chatbot")
public class ChatbotController {

    private static final Logger log = LoggerFactory.getLogger(ChatbotController.class);
    private static final int MAX_LONGITUD_MENSAJE = 500;
    private static final Pattern SESSION_ID_VALIDO = Pattern.compile("^[A-Za-z0-9_-]{8,64}$");

    private final ChatbotService chatbotService;
    private final AgenteIaService agenteIaService;
    private final ChatbotRateLimiter rateLimiter;

    public ChatbotController(ChatbotService chatbotService,
                             AgenteIaService agenteIaService,
                             ChatbotRateLimiter rateLimiter) {
        this.chatbotService = chatbotService;
        this.agenteIaService = agenteIaService;
        this.rateLimiter = rateLimiter;
    }

    /** El widget lo consulta al abrirse para saber qué modo mostrar. */
    @GetMapping("/modo")
    public Map<String, Object> modo() {
        return Map.of("agenteIa", agenteIaService.estaDisponible());
    }

    @PostMapping("/message")
    public ResponseEntity<?> handleMessage(@RequestBody ChatbotRequest request,
                                           HttpServletRequest httpRequest) {

        String ip = ClientIpResolver.obtenerIp(httpRequest);

        if (!rateLimiter.intentoPermitido(ip)) {
            long espera = rateLimiter.segundosHastaReset(ip);
            return ResponseEntity.status(429).body(Map.of(
                    "error", "Demasiados mensajes. Espera " + espera + " segundos.",
                    "retryAfter", espera
            ));
        }

        String mensaje = request.getMessage() != null ? request.getMessage().trim() : null;
        boolean esTextoLibre = mensaje != null && !mensaje.isEmpty()
                && (request.getIntent() == null || request.getIntent().isBlank());

        if (mensaje != null && mensaje.length() > MAX_LONGITUD_MENSAJE) {
            return ResponseEntity.badRequest().body(ChatbotResponse.builder()
                    .message("El mensaje es demasiado largo. Resúmelo en menos de "
                            + MAX_LONGITUD_MENSAJE + " caracteres, por favor.")
                    .build());
        }

        // ── Agente IA ──────────────────────────────────────────────
        if (esTextoLibre && agenteIaService.estaDisponible()) {
            String sessionId = request.getSessionId();
            if (sessionId == null || !SESSION_ID_VALIDO.matcher(sessionId).matches()) {
                return ResponseEntity.badRequest().body(Map.of("error", "Sesión no válida"));
            }
            try {
                String respuesta = agenteIaService.responder(sessionId, mensaje, ip);
                return ResponseEntity.ok(ChatbotResponse.builder().message(respuesta).build());
            } catch (Exception e) {
                log.error("Agente IA no disponible, usando chatbot clásico: {}", e.getMessage());
                return ResponseEntity.ok(ChatbotResponse.builder()
                        .message("Ahora mismo no puedo responderte por escrito 😔. "
                                + "Puedes usar estas opciones o llamarnos al 658 527 186.")
                        .options(List.of(
                                new ChatbotOption("📅 Reservar cita", "RESERVA"),
                                new ChatbotOption("📋 Ver tarifas", "TARIFAS"),
                                new ChatbotOption("🕒 Horario", "HORARIO"),
                                new ChatbotOption("📍 Ubicación", "UBICACION")
                        ))
                        .build());
            }
        }

        // ── Chatbot clásico (botones / sin IA) ─────────────────────
        ChatbotResponse response = chatbotService.process(mensaje, request.getIntent());
        return ResponseEntity.ok(response);
    }
}
