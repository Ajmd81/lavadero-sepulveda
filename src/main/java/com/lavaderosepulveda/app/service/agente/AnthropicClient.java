package com.lavaderosepulveda.app.service.agente;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

/**
 * Cliente mínimo de la API de mensajes de Anthropic (Claude).
 * Sin SDK: una sola llamada HTTP con RestClient y JSON de Jackson,
 * para no añadir dependencias al pom ni arriesgar el despliegue.
 */
@Component
public class AnthropicClient {

    private static final Logger log = LoggerFactory.getLogger(AnthropicClient.class);
    private static final String API_VERSION = "2023-06-01";

    private final RestClient restClient;
    private final ObjectMapper mapper;
    private final String apiKey;
    private final String model;
    private final int maxTokens;

    public AnthropicClient(ObjectMapper mapper,
                           @Value("${app.agente.api-key:}") String apiKey,
                           @Value("${app.agente.model:claude-haiku-5-5}") String model,
                           @Value("${app.agente.max-tokens:700}") int maxTokens,
                           @Value("${app.agente.base-url:https://api.anthropic.com}") String baseUrl,
                           @Value("${app.agente.timeout-segundos:30}") int timeoutSegundos) {
        this.mapper = mapper;
        this.apiKey = apiKey;
        this.model = model;
        this.maxTokens = maxTokens;

        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(10_000);
        factory.setReadTimeout(timeoutSegundos * 1000);

        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .requestFactory(factory)
                .defaultHeader("anthropic-version", API_VERSION)
                .build();
    }

    public boolean estaConfigurado() {
        return apiKey != null && !apiKey.isBlank();
    }

    /**
     * Envía una petición a /v1/messages.
     *
     * @param systemEstatico parte fija del prompt (se cachea)
     * @param systemDinamico parte que cambia (fecha/hora actual)
     * @param tools          definición de herramientas
     * @param messages       historial de la conversación
     */
    public JsonNode crearMensaje(String systemEstatico, String systemDinamico,
                                 ArrayNode tools, ArrayNode messages) {
        return crearMensaje(systemEstatico, systemDinamico, tools, messages, maxTokens);
    }

    /** Igual que el anterior pero con un límite de tokens propio (p. ej. informes más largos). */
    public JsonNode crearMensaje(String systemEstatico, String systemDinamico,
                                 ArrayNode tools, ArrayNode messages, int maxTokensRespuesta) {
        ObjectNode body = mapper.createObjectNode();
        body.put("model", model);
        body.put("max_tokens", maxTokensRespuesta);

        ArrayNode system = body.putArray("system");
        ObjectNode bloqueFijo = system.addObject();
        bloqueFijo.put("type", "text");
        bloqueFijo.put("text", systemEstatico);
        bloqueFijo.putObject("cache_control").put("type", "ephemeral");
        ObjectNode bloqueDinamico = system.addObject();
        bloqueDinamico.put("type", "text");
        bloqueDinamico.put("text", systemDinamico);

        if (tools != null && !tools.isEmpty()) body.set("tools", tools);
        body.set("messages", messages);

        try {
            // Cuerpo serializado a bytes: se envía con Content-Length (sin chunked)
            byte[] json = mapper.writeValueAsBytes(body);
            String respuesta = restClient.post()
                    .uri("/v1/messages")
                    .header("x-api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(json)
                    .retrieve()
                    .body(String.class);
            return mapper.readTree(respuesta);
        } catch (RestClientResponseException e) {
            // Solo el código y el tipo de error: el cuerpo puede repetir partes de la conversación
            log.error("Error de la API de Anthropic: HTTP {} ({})",
                    e.getStatusCode().value(), tipoDeError(e.getResponseBodyAsString()));
            throw new AgenteException("La IA no está disponible ahora mismo", e);
        } catch (Exception e) {
            log.error("Fallo llamando a la API de Anthropic: {}", e.getClass().getSimpleName());
            throw new AgenteException("La IA no está disponible ahora mismo", e);
        }
    }

    public static class AgenteException extends RuntimeException {
        public AgenteException(String msg, Throwable causa) {
            super(msg, causa);
        }
    }

    /** Extrae solo "error.type" (p. ej. rate_limit_error) de la respuesta de error. */
    private String tipoDeError(String cuerpo) {
        try {
            String tipo = mapper.readTree(cuerpo).path("error").path("type").asText("");
            return tipo.isBlank() ? "sin tipo" : tipo;
        } catch (Exception ex) {
            return "respuesta no JSON";
        }
    }
}
