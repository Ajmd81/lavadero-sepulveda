package com.lavaderosepulveda.app.controller.api;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lavaderosepulveda.app.model.agencia.AgenciaEncargo;
import com.lavaderosepulveda.app.model.agencia.AgenciaFicha;
import com.lavaderosepulveda.app.repository.agencia.AgenciaEncargoRepository;
import com.lavaderosepulveda.app.repository.agencia.AgenciaFichaRepository;
import com.lavaderosepulveda.app.service.agencia.AgenciaDatosService;
import com.lavaderosepulveda.app.service.agencia.AgenciaIaService;
import com.lavaderosepulveda.app.service.agencia.AgenciaUsoService;
import com.lavaderosepulveda.app.service.agente.AnthropicClient.AgenteException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Agencia de IA del panel. Protegida con JWT (todo /api/** que no sea público lo exige en SecurityConfig).
 * Lee los datos del negocio y guarda borradores; no modifica citas, clientes ni facturas.
 */
@RestController
@RequestMapping("/api/agencia")
public class AgenciaController {

    private static final Set<String> SECTORES = Set.of("facturas", "correo", "marketing", "publicidad", "redes");
    private static final ZoneId ZONA = ZoneId.of("Europe/Madrid");
    private static final int MAX_TEXTO = 20_000;
    /** Las columnas TEXT de MySQL admiten 65.535 bytes. */
    private static final int MAX_BYTES = 60_000;

    private final AgenciaIaService ia;
    private final AgenciaDatosService datos;
    private final AgenciaUsoService uso;
    private final AgenciaEncargoRepository encargos;
    private final AgenciaFichaRepository fichas;
    private final ObjectMapper mapper;

    public AgenciaController(AgenciaIaService ia, AgenciaDatosService datos, AgenciaUsoService uso,
                             AgenciaEncargoRepository encargos, AgenciaFichaRepository fichas, ObjectMapper mapper) {
        this.ia = ia;
        this.datos = datos;
        this.uso = uso;
        this.encargos = encargos;
        this.fichas = fichas;
        this.mapper = mapper;
    }

    public record EncargoDTO(String id, String sector, String peticion, JsonNode partes,
                             AgenciaEncargo.Estado estado, Long creado) {}

    @GetMapping("/estado")
    public Map<String, Object> estado() {
        return Map.of("configurada", ia.configurada(), "usadasHoy", uso.usadasHoy(), "tope", uso.tope());
    }

    /** Un agente hace su parte. Devuelve texto; el panel lo guarda como borrador. */
    @PostMapping("/trabajar")
    public ResponseEntity<?> trabajar(@RequestBody AgenciaIaService.Encargo e) {
        exigir(e.sector() != null && SECTORES.contains(e.sector()), "Equipo no válido");
        exigir(cabe(e.agente(), 40) && cabe(e.puesto(), 120) && cabe(e.instrucciones(), 1_000), "Agente no válido");
        exigir(cabe(e.peticion(), MAX_TEXTO), "Escribe el encargo (máximo " + MAX_TEXTO + " caracteres)");
        exigir(e.companeros() == null || (e.companeros().size() <= 3
                && e.companeros().stream().allMatch(c -> c != null && cabe(c.texto(), MAX_TEXTO))), "Demasiado texto de los compañeros");
        exigir(e.cambios() == null || (cabe(e.cambios(), MAX_TEXTO) && cabe(e.actual(), MAX_TEXTO)), "Corrección no válida");

        if (!ia.configurada()) return error(HttpStatus.SERVICE_UNAVAILABLE, "SIN_CLAVE");
        try {
            return ResponseEntity.ok(ia.trabajar(e));
        } catch (AgenciaIaService.TopeAlcanzadoException ex) {
            return error(HttpStatus.TOO_MANY_REQUESTS, "TOPE");
        } catch (AgenteException | IllegalStateException ex) {
            return error(HttpStatus.BAD_GATEWAY, "IA_NO_DISPONIBLE");
        }
    }

    @GetMapping("/cuentas")
    public Map<String, Object> cuentas(@RequestParam int anio, @RequestParam int trimestre) {
        return Map.of("trimestre", datos.trimestre(anio, trimestre),
                "cobros", datos.pendientesDeCobro(), "pagos", datos.pendientesDePago());
    }

    @GetMapping("/encargos")
    public List<EncargoDTO> listar() {
        return encargos.findTop200ByOrderByCreadoDesc().stream().map(this::aDto).toList();
    }

    /** Quién es cada reserva, factura o compra que nombra el trabajo. Va aparte del texto para que no vuelva a la IA. */
    @GetMapping("/encargos/{id}/referencias")
    public List<AgenciaDatosService.Referencia> referencias(@PathVariable String id) {
        return encargos.findById(id).map(e -> datos.referencias(e.getPeticion() + "\n"
                + String.join("\n", aDto(e).partes().findValuesAsText("t")))).orElse(List.of());
    }

    @PutMapping("/encargos/{id}")
    public EncargoDTO guardar(@PathVariable String id, @RequestBody EncargoDTO d) {
        exigir(id.matches("[a-z0-9]{6,40}"), "Identificador no válido");
        exigir(d.sector() != null && SECTORES.contains(d.sector()), "Equipo no válido");
        exigir(cabe(d.peticion(), MAX_TEXTO) && bytes(d.peticion()) <= MAX_BYTES, "Encargo no válido");
        exigir(d.partes() != null && d.partes().isArray() && !d.partes().isEmpty() && d.partes().size() <= 4, "Encargo sin contenido");
        String partes = d.partes().toString();
        exigir(bytes(partes) <= MAX_BYTES, "El trabajo es demasiado largo para guardarlo");

        AgenciaEncargo e = encargos.findById(id).orElseGet(() -> {
            AgenciaEncargo n = new AgenciaEncargo();
            n.setId(id);
            n.setCreado(LocalDateTime.now(ZONA));
            return n;
        });
        e.setSector(d.sector());
        e.setPeticion(d.peticion());
        e.setPartes(partes);
        e.setEstado(d.estado() == null ? AgenciaEncargo.Estado.revisar : d.estado());
        return aDto(encargos.save(e));
    }

    @DeleteMapping("/encargos/{id}")
    public ResponseEntity<Void> borrar(@PathVariable String id) {
        encargos.findById(id).ifPresent(encargos::delete);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/ficha")
    public JsonNode ficha() throws JsonProcessingException {
        return mapper.readTree(fichas.findById(AgenciaFicha.UNICA).map(AgenciaFicha::getDatos).orElse("{}"));
    }

    @PutMapping("/ficha")
    public JsonNode guardarFicha(@RequestBody Map<String, String> campos) throws JsonProcessingException {
        String json = mapper.writeValueAsString(campos);
        exigir(campos.size() <= 20 && json.length() <= MAX_TEXTO, "La ficha es demasiado larga");
        AgenciaFicha f = fichas.findById(AgenciaFicha.UNICA).orElseGet(AgenciaFicha::new);
        f.setDatos(json);
        fichas.save(f);
        return mapper.readTree(json);
    }

    // ── Ayudas ───────────────────────────────────────────────────────────────

    private EncargoDTO aDto(AgenciaEncargo e) {
        JsonNode partes;
        try {
            partes = mapper.readTree(e.getPartes());
        } catch (JsonProcessingException ex) {
            partes = mapper.createArrayNode();
        }
        return new EncargoDTO(e.getId(), e.getSector(), e.getPeticion(), partes, e.getEstado(),
                e.getCreado().atZone(ZONA).toInstant().toEpochMilli());
    }

    private static void exigir(boolean ok, String mensaje) {
        if (!ok) throw new IllegalArgumentException(mensaje);
    }

    private static boolean cabe(String s, int max) { return s != null && !s.isBlank() && s.length() <= max; }

    private static int bytes(String s) { return s.getBytes(StandardCharsets.UTF_8).length; }

    private static ResponseEntity<Map<String, String>> error(HttpStatus estado, String codigo) {
        return ResponseEntity.status(estado).body(Map.of("codigo", codigo));
    }
}
