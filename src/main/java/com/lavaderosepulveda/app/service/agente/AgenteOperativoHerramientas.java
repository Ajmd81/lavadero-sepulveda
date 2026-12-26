package com.lavaderosepulveda.app.service.agente;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lavaderosepulveda.app.model.agente.AgenteAccion;
import com.lavaderosepulveda.app.model.agente.AgenteAccion.Tipo;
import com.lavaderosepulveda.app.model.cita.Cita;
import com.lavaderosepulveda.app.model.enums.EstadoCita;
import com.lavaderosepulveda.app.repository.agente.AgenteAccionRepository;
import com.lavaderosepulveda.app.service.cita.CitaService;
import com.lavaderosepulveda.app.service.cliente.BajaComunicacionService;
import com.lavaderosepulveda.app.service.notification.EmailService;
import com.lavaderosepulveda.app.util.DateTimeFormatUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.thymeleaf.context.Context;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Herramientas del agente autónomo.
 *
 * IMPORTANTE: las reglas de seguridad están AQUÍ, en Java, no en el prompt.
 * Aunque el modelo se equivoque, una herramienta nunca:
 *  - manda dos recordatorios de pago a la misma reserva,
 *  - anula una reserva con menos de 24 h o sin haber avisado antes al cliente,
 *  - marca NO PRESENTADO antes de 15 minutos de la hora o si ya consta la llegada,
 *  - escribe al cliente precios, fechas o datos del Bizum inventados (esos los pone el código).
 *
 * En modo OBSERVAR las acciones se validan y se registran como simuladas, sin ejecutarse.
 */
@Component
public class AgenteOperativoHerramientas {

    private static final Logger log = LoggerFactory.getLogger(AgenteOperativoHerramientas.class);
    private static final ZoneId ZONA = ZoneId.of("Europe/Madrid");

    static final int HORAS_MIN_ANTES_RECORDATORIO = 1;
    static final int HORAS_MIN_ANTES_ANULAR = 24;
    static final int HORAS_MIN_TRAS_RECORDATORIO = 2;
    static final int MINUTOS_CORTESIA_NO_PRESENTADO = 15;

    static final int DIAS_MAX_RECUPERACION = 3;
    static final int MAX_AVISOS_DUENO_DIA = 3;
    private static final int MAX_LONGITUD_MENSAJE = 500;

    private final ObjectMapper mapper;
    private final CitaService citaService;
    private final EmailService emailService;
    private final AgenteAccionRepository accionRepository;
    private final BajaComunicacionService bajas;
    private final String webBaseUrl;
    private final String emailDueno;

    public AgenteOperativoHerramientas(ObjectMapper mapper, CitaService citaService, EmailService emailService,
                                       AgenteAccionRepository accionRepository,
                                       BajaComunicacionService bajas,
                                       @Value("${app.web.base-url:https://www.lavaderosepulveda.es}") String webBaseUrl,
                                       @Value("${app.agente.autonomo.email-dueno:${spring.mail.username:}}") String emailDueno) {
        this.mapper = mapper;
        this.citaService = citaService;
        this.emailService = emailService;
        this.accionRepository = accionRepository;
        this.bajas = bajas;
        this.webBaseUrl = webBaseUrl;
        this.emailDueno = emailDueno;
    }

    public String getEmailDueno() { return emailDueno; }

    // =====================================================================
    // DEFINICIONES (lo que ve el modelo)
    // =====================================================================

    public ArrayNode definiciones() {
        ArrayNode t = mapper.createArrayNode();

        t.add(tool("enviar_recordatorio_pago",
                "Envía al cliente UN email recordándole que su reserva web está pendiente del Bizum del 50 %. "
                        + "El email ya incluye automáticamente servicio, fecha, hora, importe, número de Bizum y concepto; "
                        + "tú solo escribes una frase breve y amable para el cliente (sin datos ni importes).",
                schema(new String[]{"numero_reserva", "integer", "Número de reserva"},
                        new String[]{"mensaje_breve", "string", "1-2 frases cercanas para el cliente, sin importes ni fechas"})));

        t.add(tool("anular_reserva_impagada",
                "Anula una reserva web que sigue sin pagar. Solo es posible si han pasado al menos 24 h desde la reserva "
                        + "y, si el cliente tiene email, al menos 2 h desde el recordatorio de pago. El cliente recibe un email de anulación.",
                schema(new String[]{"numero_reserva", "integer", "Número de reserva"},
                        new String[]{"motivo", "string", "Motivo breve que quedará en la cita"})));

        t.add(tool("marcar_no_presentado",
                "Marca como NO PRESENTADO una cita de hoy cuyo cliente no ha llegado 15 minutos después de su hora.",
                schema(new String[]{"numero_reserva", "integer", "Número de reserva"})));

        t.add(tool("enviar_email_recuperacion",
                "Envía UN email (a partir del día siguiente) a un cliente que no se presentó en los últimos 3 días, invitándole a reservar otro día "
                        + "(el email incluye el enlace de reserva). El texto es fijo y lo pone el sistema.",
                schema(new String[]{"numero_reserva", "integer", "Número de la cita no presentada"})));

        t.add(tool("avisar_al_dueno",
                "Envía un aviso por email al dueño para algo que necesita decisión humana "
                        + "(p. ej. una cita de hoy sin pagar a punto de empezar). Máximo 3 avisos al día: úsalo solo si es importante.",
                schema(new String[]{"asunto", "string", "Asunto corto"},
                        new String[]{"mensaje", "string", "Qué pasa y qué decisión hace falta. Identifica cada cita como \"reserva N\": "
                                + "el sistema añade el nombre y el teléfono del cliente"})));
        return t;
    }

    // =====================================================================
    // EJECUCIÓN
    // =====================================================================

    public String ejecutar(String nombre, JsonNode in, boolean simular) {
        try {
            ObjectNode r = switch (nombre) {
                case "enviar_recordatorio_pago"  -> recordatorioPago(in, simular);
                case "anular_reserva_impagada"   -> anularImpagada(in, simular);
                case "marcar_no_presentado"      -> noPresentado(in, simular);
                case "enviar_email_recuperacion" -> recuperacion(in, simular);
                case "avisar_al_dueno"           -> avisarDueno(in, simular);
                default -> error("Herramienta desconocida: " + nombre);
            };
            return mapper.writeValueAsString(r);
        } catch (Exception e) {
            log.warn("Agente autónomo: {} rechazada: {}", nombre, e.getMessage());
            return "{\"error\":\"" + (e.getMessage() == null ? "Error interno" : e.getMessage().replace("\"", "'")) + "\"}";
        }
    }

    private ObjectNode recordatorioPago(JsonNode in, boolean simular) {
        Cita c = cita(in);
        exigir(c.getEstado() == EstadoCita.PENDIENTE, "La reserva no está pendiente de pago");
        exigir("WEB".equals(c.getOrigen()), "Solo las reservas web requieren Bizum");
        exigir(tieneEmail(c), "El cliente no tiene email");
        exigir(!yaHecha(Tipo.RECORDATORIO_PAGO, c.getId(), simular), "Ya se envió un recordatorio de pago a esta reserva");
        exigir(horasDesdeReserva(c) >= HORAS_MIN_ANTES_RECORDATORIO, "La reserva es muy reciente; espera al menos 1 h");
        exigir(inicioCita(c).isAfter(LocalDateTime.now(ZONA)), "La cita ya ha empezado");

        String mensaje = mensajeCliente(in);
        if (!simular) {
            Map<String, String> detalles = detallesCita(c);
            double senal = Math.round(c.getTipoLavado().getPrecio() * 0.5 * 100.0) / 100.0;
            detalles.put("Señal (50 %)", String.format(Locale.forLanguageTag("es-ES"), "%.2f €", senal));
            detalles.put("Bizum al", "658 527 186");
            detalles.put("Concepto", "Reserva " + c.getId());
            enviarCliente(c, "Tu reserva nº " + c.getId() + " está pendiente de pago",
                    "Reserva pendiente de pago", mensaje, detalles,
                    "Si no recibimos el Bizum, la reserva podría anularse. Si ya lo has hecho, ignora este mensaje.",
                    null, null);
        }
        return registrar(Tipo.RECORDATORIO_PAGO, c.getId(), "Recordatorio de pago. Mensaje: " + mensaje, simular);
    }

    private ObjectNode anularImpagada(JsonNode in, boolean simular) {
        Cita c = cita(in);
        exigir(c.getEstado() == EstadoCita.PENDIENTE, "La reserva no está pendiente de pago");
        exigir("WEB".equals(c.getOrigen()), "Solo se anulan automáticamente reservas web");
        exigir(horasDesdeReserva(c) >= HORAS_MIN_ANTES_ANULAR, "Aún no han pasado 24 h desde la reserva");
        if (tieneEmail(c)) {
            AgenteAccion rec = accionRepository
                    .findFirstByTipoAndCitaIdAndSimuladaOrderByFechaHoraDesc(Tipo.RECORDATORIO_PAGO, c.getId(), simular)
                    .orElseThrow(() -> new IllegalStateException("Primero hay que enviar el recordatorio de pago"));
            exigir(Duration.between(rec.getFechaHora(), ahora()).toHours() >= HORAS_MIN_TRAS_RECORDATORIO,
                    "El recordatorio se envió hace menos de 2 h; espera");
        }
        String motivo = recortar(texto(in, "motivo", "Sin pago de la señal en plazo"), 200);
        if (!simular) {
            // El motivo que ve el cliente es fijo; el del modelo queda solo en el registro interno
            citaService.cancelarCita(c.getId(),
                    "No hemos recibido el pago de la señal en el plazo de 24 horas");   // envía email de cancelación
        }
        return registrar(Tipo.ANULACION_IMPAGO, c.getId(), "Anulada por impago. Motivo: " + motivo, simular);
    }

    private ObjectNode noPresentado(JsonNode in, boolean simular) {
        Cita c = cita(in);
        LocalDateTime ahora = LocalDateTime.now(ZONA);
        exigir(c.getFecha().equals(ahora.toLocalDate()), "Solo se marcan citas de hoy");
        exigir(c.getEstado() == EstadoCita.CONFIRMADA || c.getEstado() == EstadoCita.PENDIENTE,
                "La cita está en estado " + c.getEstado().getDescripcion());
        exigir(c.getHoraLlegada() == null, "Consta la llegada del cliente");
        exigir(!ahora.isBefore(inicioCita(c).plusMinutes(MINUTOS_CORTESIA_NO_PRESENTADO)),
                "Aún no han pasado 15 minutos desde la hora de la cita");
        if (!simular) citaService.marcarNoPresentado(c.getId());
        return registrar(Tipo.NO_PRESENTADO, c.getId(),
                "No presentado (cita a las " + DateTimeFormatUtils.formatearHoraCorta(c.getHora()) + ")", simular);
    }

    private ObjectNode recuperacion(JsonNode in, boolean simular) {
        Cita c = cita(in);
        exigir(c.getEstado() == EstadoCita.NO_PRESENTADO, "Solo para citas no presentadas");
        exigir(!c.getFecha().isBefore(LocalDate.now(ZONA).minusDays(DIAS_MAX_RECUPERACION)),
                "La cita es de hace más de 3 días");
        exigir(c.getFecha().isBefore(LocalDate.now(ZONA)), "Se escribe a partir del día siguiente, no el mismo día");
        exigir(tieneEmail(c), "El cliente no tiene email");
        exigir(!bajas.estaDeBaja(c.getEmail()), "El cliente pidió no recibir este tipo de emails");
        exigir(!yaHecha(Tipo.RECUPERACION, c.getId(), simular), "Ya se le envió un email de recuperación");

        // Texto fijo y revisado: la IA solo decide si se envía, no lo redacta. Así el email nunca
        // puede convertirse en publicidad (descuentos, ofertas) y sigue dentro del art. 21.2 LSSI.
        String mensaje = textoRecuperacion(c);
        if (!simular) {
            // Comunicación no imprescindible: lleva enlace de baja (LSSI art. 21.2)
            Context ctx = contextoBase("Te echamos de menos", c.getNombre(), mensaje, Map.of(), null,
                    "Reservar otro día", webBaseUrl + "/nueva-cita");
            ctx.setVariable("bajaUrl", bajas.urlBaja(c.getEmail()));
            emailService.enviarEmailPersonalizado(c.getEmail(),
                    "¿Buscamos otro día para tu " + c.getTipoLavado().getLabel().toLowerCase() + "?",
                    "emails/agente-mensaje", ctx);
        }
        return registrar(Tipo.RECUPERACION, c.getId(), "Email de recuperación. Mensaje: " + mensaje, simular);
    }

    private ObjectNode avisarDueno(JsonNode in, boolean simular) {
        exigir(emailDueno != null && !emailDueno.isBlank(), "No hay email del dueño configurado");
        long avisosHoy = accionRepository.findByFechaHoraGreaterThanEqualOrderByFechaHoraAsc(
                        LocalDate.now(ZONA).atStartOfDay()).stream()
                .filter(a -> a.getTipo() == Tipo.AVISO_DUENO && a.getSimulada() == simular).count();
        exigir(avisosHoy < MAX_AVISOS_DUENO_DIA, "Ya se han enviado 3 avisos hoy");

        String asunto = recortar(obligatorio(in, "asunto"), 120);
        String mensaje = recortar(obligatorio(in, "mensaje"), 1500);
        if (!simular) {
            // Los nombres se añaden solo al email: el registro se guarda sin ellos porque vuelve a la IA
            Context ctx = contextoBase("Aviso del agente", null, conClientes(mensaje), Map.of(), null, null, null);
            emailService.enviarEmailPersonalizado(emailDueno, "[Agente IA] " + conClientes(asunto), "emails/agente-mensaje", ctx);
        }
        return registrar(Tipo.AVISO_DUENO, null, asunto + " — " + mensaje, simular);
    }

    // =====================================================================
    // HELPERS
    // =====================================================================

    private static final Pattern MENCION_RESERVA =
            Pattern.compile("\\breserva\\s+(?:n[º°.]{1,2}\\s*|n[úu]mero\\s+|#\\s*)?(\\d{1,18})\\b",
                    Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    /**
     * La IA no recibe datos de contacto: solo conoce las citas por su número. Aquí se añade el nombre y el
     * teléfono tras la primera mención de cada "reserva N", para los textos que lee el dueño.
     * El resultado NUNCA debe volver a la IA.
     */
    String conClientes(String texto) {
        Set<Long> vistas = new HashSet<>();
        return MENCION_RESERVA.matcher(texto).replaceAll(m -> {
            long id = Long.parseLong(m.group(1));
            String contacto = vistas.add(id)
                    ? citaService.obtenerCitaPorId(id).map(c -> " (" + contacto(c) + ")").orElse("")
                    : "";
            return Matcher.quoteReplacement(m.group() + contacto);
        });
    }

    static String contacto(Cita c) {
        return Stream.of(c.getNombre(), c.getTelefono())
                .filter(v -> v != null && !v.isBlank())
                .collect(Collectors.joining(", "));
    }

    private void enviarCliente(Cita c, String asunto, String titulo, String mensaje, Map<String, String> detalles,
                               String nota, String ctaTexto, String ctaUrl) {
        Context ctx = contextoBase(titulo, c.getNombre(), mensaje, detalles, nota, ctaTexto, ctaUrl);
        emailService.enviarEmailPersonalizado(c.getEmail(), asunto, "emails/agente-mensaje", ctx);
    }

    Context contextoBase(String titulo, String nombre, String mensaje, Map<String, String> detalles,
                         String nota, String ctaTexto, String ctaUrl) {
        Context ctx = new Context(Locale.forLanguageTag("es-ES"));
        ctx.setVariable("titulo", titulo);
        ctx.setVariable("nombre", nombre);
        ctx.setVariable("lineas", mensaje == null ? java.util.List.of() : java.util.Arrays.asList(mensaje.split("\\R")));
        ctx.setVariable("detalles", detalles);
        ctx.setVariable("nota", nota);
        ctx.setVariable("ctaTexto", ctaTexto);
        ctx.setVariable("ctaUrl", ctaUrl);
        return ctx;
    }

    private Map<String, String> detallesCita(Cita c) {
        Map<String, String> d = new LinkedHashMap<>();
        d.put("Nº de reserva", String.valueOf(c.getId()));
        d.put("Servicio", c.getTipoLavado().getDescripcion());
        d.put("Fecha", DateTimeFormatUtils.formatearFechaCompleta(c.getFecha()));
        d.put("Hora", DateTimeFormatUtils.formatearHoraCorta(c.getHora()));
        d.put("Precio", String.format(Locale.forLanguageTag("es-ES"), "%.2f €", c.getTipoLavado().getPrecio()));
        return d;
    }

    private ObjectNode registrar(Tipo tipo, Long citaId, String detalle, boolean simular) {
        accionRepository.save(new AgenteAccion(ahora(), tipo, citaId, recortar(detalle, 2000), simular));
        log.info("Agente autónomo {}: {} cita={}", simular ? "(SIMULADO)" : "", tipo, citaId);
        ObjectNode r = mapper.createObjectNode();
        r.put("ok", true);
        r.put("simulada", simular);
        return r;
    }

    private boolean yaHecha(Tipo tipo, Long citaId, boolean simular) {
        return accionRepository.existsByTipoAndCitaIdAndSimulada(tipo, citaId, simular);
    }

    private Cita cita(JsonNode in) {
        long id = in.path("numero_reserva").asLong(-1);
        return citaService.obtenerCitaPorId(id)
                .orElseThrow(() -> new IllegalArgumentException("No existe la reserva " + id));
    }

    /** Las fechas de creación se guardan con el reloj del servidor: se comparan con ese mismo reloj. */
    /** Texto único del email de recuperación (aprobado; sin precios, descuentos ni ofertas). */
    static String textoRecuperacion(Cita c) {
        String dia = c.getFecha().format(java.time.format.DateTimeFormatter.ofPattern("d/M"));
        return "El " + dia + " no pudimos verte en tu cita. Si quieres, puedes elegir otro día "
                + "cuando te venga bien desde el botón de abajo.";
    }

    static long horasDesdeReserva(Cita c) {
        if (c.getCreatedAt() == null) return 0;
        // createdAt se guarda con la zona del servidor (@PrePersist: LocalDateTime.now(), UTC en Railway).
        // Se compara en esa MISMA zona; usar aquí Europe/Madrid desfasaría el cálculo 1-2 horas.
        return Duration.between(c.getCreatedAt(), LocalDateTime.now(ZoneId.systemDefault())).toHours();
    }

    static LocalDateTime inicioCita(Cita c) {
        return LocalDateTime.of(c.getFecha(), c.getHora() != null ? c.getHora() : LocalTime.MIDNIGHT);
    }

    /** Hora de España, para registrar acciones. */
    static LocalDateTime ahora() {
        return LocalDateTime.now(ZONA).withNano(0);
    }

    static boolean tieneEmail(Cita c) {
        return c.getEmail() != null && c.getEmail().contains("@") && c.getEmail().contains(".");
    }

    private String mensajeCliente(JsonNode in) {
        return recortar(texto(in, "mensaje_breve", "Te escribimos sobre tu reserva en Lavadero Sepúlveda."),
                MAX_LONGITUD_MENSAJE);
    }

    private static void exigir(boolean condicion, String motivo) {
        if (!condicion) throw new IllegalStateException(motivo);
    }

    private static String texto(JsonNode in, String campo, String porDefecto) {
        JsonNode n = in.get(campo);
        String v = (n == null || n.isNull()) ? null : n.asText().trim();
        return (v == null || v.isEmpty()) ? porDefecto : v;
    }

    private static String obligatorio(JsonNode in, String campo) {
        String v = texto(in, campo, null);
        if (v == null) throw new IllegalArgumentException("Falta " + campo);
        return v;
    }

    private static String recortar(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max);
    }

    private ObjectNode error(String msg) {
        ObjectNode e = mapper.createObjectNode();
        e.put("error", msg);
        return e;
    }

    private ObjectNode tool(String name, String description, ObjectNode schema) {
        ObjectNode t = mapper.createObjectNode();
        t.put("name", name);
        t.put("description", description);
        t.set("input_schema", schema);
        return t;
    }

    /** Cada campo: {nombre, tipo, descripción}. Todos obligatorios. */
    private ObjectNode schema(String[]... campos) {
        ObjectNode s = mapper.createObjectNode();
        s.put("type", "object");
        ObjectNode props = s.putObject("properties");
        ArrayNode req = s.putArray("required");
        for (String[] c : campos) {
            ObjectNode p = props.putObject(c[0]);
            p.put("type", c[1]);
            p.put("description", c[2]);
            req.add(c[0]);
        }
        return s;
    }
}
