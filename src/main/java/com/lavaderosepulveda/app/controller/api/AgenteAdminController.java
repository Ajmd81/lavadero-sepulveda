package com.lavaderosepulveda.app.controller.api;

import com.lavaderosepulveda.app.model.agente.AgenteAccion;
import com.lavaderosepulveda.app.service.agente.AgenteOperativoService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * Control del agente autónomo desde el panel.
 * Protegido con JWT (todo /api/** que no sea público requiere login en SecurityConfig).
 */
@RestController
@RequestMapping("/api/agente")
public class AgenteAdminController {

    private final AgenteOperativoService agente;

    public AgenteAdminController(AgenteOperativoService agente) {
        this.agente = agente;
    }

    /** Habilitado, modo (OBSERVAR/ACTUAR) y si hay API key. */
    @GetMapping("/estado")
    public Map<String, Object> estado() {
        return agente.estado();
    }

    /** Últimas 100 acciones (reales y simuladas). */
    @GetMapping("/acciones")
    public List<AgenteAccion> acciones() {
        return agente.ultimasAcciones();
    }

    /** Lanza una revisión ahora mismo (útil para probar). */
    @PostMapping("/revisar")
    public ResponseEntity<Map<String, String>> revisar() {
        return ResponseEntity.ok(Map.of("resultado", agente.revisar()));
    }

    /** Envía el informe diario ahora mismo. */
    @PostMapping("/informe")
    public ResponseEntity<Map<String, String>> informe() {
        return ResponseEntity.ok(Map.of("informe", agente.enviarInforme()));
    }
}
