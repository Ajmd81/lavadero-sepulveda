package com.lavaderosepulveda.app.service.agente;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lavaderosepulveda.app.model.agente.AgenteAccion;
import com.lavaderosepulveda.app.model.cita.Cita;
import com.lavaderosepulveda.app.model.enums.EstadoCita;
import com.lavaderosepulveda.app.repository.agente.AgenteAccionRepository;
import com.lavaderosepulveda.app.repository.cita.CitaRepository;
import com.lavaderosepulveda.app.service.cliente.BajaComunicacionService;
import com.lavaderosepulveda.app.service.notification.EmailService;
import com.lavaderosepulveda.app.util.DateTimeFormatUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.thymeleaf.context.Context;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.*;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.Collectors;

/**
 * Agente autónomo del lavadero.
 *
 * Cada 30 minutos en horario de trabajo:
 *  1. Reúne la situación (reservas sin pagar, clientes que no llegan, no presentados recientes).
 *  2. Si no hay nada que revisar, no llama a la IA (coste cero).
 *  3. Si hay algo, Claude decide qué hacer usando herramientas con límites estrictos.
 *
 * Y una vez al día manda un informe al dueño.
 *
 * Modo OBSERVAR (por defecto): no ejecuta nada, solo registra lo que HARÍA y lo cuenta en el informe.
 * Modo ACTUAR: ejecuta las acciones.
 */
@Service
public class AgenteOperativoService {

    private static final Logger log = LoggerFactory.getLogger(AgenteOperativoService.class);
    private static final ZoneId ZONA = ZoneId.of("Europe/Madrid");
    private static final Locale ES = Locale.forLanguageTag("es-ES");
    private static final int MAX_ITERACIONES = 8;

    private static final String SYSTEM_PROMPT = """
            Eres el agente operativo de Lavadero Sepúlveda (lavadero de coches a mano en Córdoba).
            Trabajas solo, sin que nadie te escriba: cada media hora recibes la situación actual del negocio
            y decides qué acciones tomar con tus herramientas. Nadie va a leer tu texto final salvo en los registros,
            así que no expliques mucho: actúa y termina con un resumen de una línea.

            NORMAS DEL NEGOCIO
            - Las reservas web se confirman pagando por Bizum el 50 % en 24 h. Si no se paga, se pueden anular.
            - Si el cliente no llega 15 minutos después de su hora, la cita se marca como no presentada.

            CRITERIO
            - Reservas pendientes de pago: primero un recordatorio (si tiene email y han pasado ≥1 h). Anula solo
              cuando la herramienta lo permita (≥24 h y ≥2 h desde el recordatorio). Si la cita es hoy o mañana temprano
              y aún está sin pagar, no anules por tu cuenta: avisa al dueño para que decida (llamar al cliente).
            - Clientes de hoy que no han llegado pasados 15 minutos: márcalos como no presentados.
            - No presentados recientes con email: decide si enviar el único email de recuperación. Su texto es fijo:
              no lo redactas tú.
            - No repitas un aviso al dueño que ya aparezca en "avisos_al_dueno_ya_enviados_hoy".
            - Si una herramienta rechaza una acción, NO insistas con la misma: pasa a la siguiente.
            - Los mensajes a clientes: en español, 1-2 frases, tono cercano y profesional, tuteando.
              Nunca escribas importes, fechas, horas ni datos de pago (el sistema los añade). Nunca ofrezcas descuentos.
            - Por privacidad no recibes el nombre ni el teléfono de los clientes. Al avisar al dueño identifica cada
              cita como "reserva N" (repitiendo la palabra "reserva" en cada una): el sistema le añade los datos.
              En los mensajes a clientes no uses nombres ni huecos por rellenar: el sistema ya los saluda.
            - Ante la duda, no hagas nada: es preferible no actuar a molestar a un cliente.
            """;

    private static final String SYSTEM_INFORME = """
            Eres el agente operativo de Lavadero Sepúlveda. Escribe el informe diario para Antonio, el dueño.
            Recibirás datos en JSON. Escribe en español, en texto plano (sin markdown, sin asteriscos),
            con estas secciones en mayúsculas: RESUMEN DE HOY, PENDIENTE DE TU ATENCIÓN, MAÑANA, LO QUE HA HECHO EL AGENTE.
            Usa guiones para las listas. Sé breve y concreto, sin relleno.
            Por privacidad no recibes los nombres de los clientes: identifica cada cita como "reserva N" (repitiendo la
            palabra "reserva" en cada una) y el sistema añadirá el nombre y el teléfono. No digas que faltan.
            En "PENDIENTE DE TU ATENCIÓN" incluye reservas sin pagar con cita próxima y citas completadas sin facturar.
            Si las acciones del agente son simuladas, dilo claramente ("habría hecho") y
            señala cualquier acción que te parezca dudosa para que Antonio valore activar el modo real.
            No inventes datos que no estén en el JSON.
            """;

    private final AnthropicClient client;
    private final AgenteOperativoHerramientas herramientas;
    private final CitaRepository citaRepository;
    private final AgenteAccionRepository accionRepository;
    private final EmailService emailService;
    private final BajaComunicacionService bajas;
    private final ObjectMapper mapper;
    private final ArrayNode definiciones;
    private final ReentrantLock lock = new ReentrantLock();

    private final boolean habilitado;
    private final boolean modoActuar;

    public AgenteOperativoService(AnthropicClient client, AgenteOperativoHerramientas herramientas,
                                  CitaRepository citaRepository, AgenteAccionRepository accionRepository,
                                  EmailService emailService, BajaComunicacionService bajas, ObjectMapper mapper,
                                  @Value("${app.agente.autonomo.enabled:true}") boolean habilitado,
                                  @Value("${app.agente.autonomo.modo:OBSERVAR}") String modo) {
        this.client = client;
        this.herramientas = herramientas;
        this.citaRepository = citaRepository;
        this.accionRepository = accionRepository;
        this.emailService = emailService;
        this.bajas = bajas;
        this.mapper = mapper;
        this.definiciones = herramientas.definiciones();
        this.habilitado = habilitado;
        this.modoActuar = "ACTUAR".equalsIgnoreCase(modo);
        log.info("Agente autónomo: {} en modo {}", habilitado ? "habilitado" : "deshabilitado",
                modoActuar ? "ACTUAR" : "OBSERVAR (solo registra)");
    }

    public Map<String, Object> estado() {
        return Map.of("habilitado", habilitado, "iaConfigurada", client.estaConfigurado(),
                "modo", modoActuar ? "ACTUAR" : "OBSERVAR");
    }

    // =====================================================================
    // CICLO DE REVISIÓN
    // =====================================================================

    @Scheduled(cron = "${app.agente.autonomo.cron:0 */30 8-19 * * MON-SAT}", zone = "Europe/Madrid")
    public void revisionProgramada() {
        if (habilitado && client.estaConfigurado()) revisar();
    }

    /** @return resumen de lo hecho en esta revisión */
    public String revisar() {
        if (!lock.tryLock()) return "Ya hay una revisión en marcha";
        try {
            ObjectNode situacion = construirSituacion();
            if (situacion.path("total_casos").asInt() == 0) {
                log.debug("Agente autónomo: nada que revisar");
                return "Nada que revisar";
            }
            return ejecutarBucle(situacion);
        } catch (Exception e) {
            log.error("Agente autónomo: fallo en la revisión: {}", e.getMessage(), e);
            return "Error: " + e.getMessage();
        } finally {
            lock.unlock();
        }
    }

    private String ejecutarBucle(ObjectNode situacion) throws Exception {
        boolean simular = !modoActuar;
        ArrayNode mensajes = mapper.createArrayNode();
        ObjectNode inicial = mensajes.addObject();
        inicial.put("role", "user");
        inicial.put("content", "Situación actual:\n" + mapper.writerWithDefaultPrettyPrinter().writeValueAsString(situacion));

        int acciones = 0;
        for (int i = 0; i < MAX_ITERACIONES; i++) {
            JsonNode resp = client.crearMensaje(SYSTEM_PROMPT, contextoFecha(), definiciones, mensajes, 1200);
            JsonNode contenido = resp.path("content");
            ObjectNode asistente = mensajes.addObject();
            asistente.put("role", "assistant");
            asistente.set("content", contenido);

            if (!"tool_use".equals(resp.path("stop_reason").asText())) {
                String resumen = texto(contenido);
                log.info("Agente autónomo: revisión terminada ({} acciones). {}", acciones, resumen);
                return resumen.isBlank() ? acciones + " acciones" : resumen;
            }

            ObjectNode resultados = mensajes.addObject();
            resultados.put("role", "user");
            ArrayNode bloques = resultados.putArray("content");
            for (JsonNode b : contenido) {
                if (!"tool_use".equals(b.path("type").asText())) continue;
                String salida = herramientas.ejecutar(b.path("name").asText(), b.path("input"), simular);
                if (salida.contains("\"ok\":true")) acciones++;
                ObjectNode tr = bloques.addObject();
                tr.put("type", "tool_result");
                tr.put("tool_use_id", b.path("id").asText());
                tr.put("content", salida);
                if (salida.startsWith("{\"error\"")) tr.put("is_error", true);
            }
        }
        log.warn("Agente autónomo: máximo de iteraciones alcanzado ({} acciones)", acciones);
        return acciones + " acciones (máximo de iteraciones)";
    }

    /** Foto del negocio con SOLO los casos que pueden requerir acción. */
    ObjectNode construirSituacion() {
        LocalDate hoy = LocalDate.now(ZONA);
        LocalDateTime ahora = LocalDateTime.now(ZONA);
        boolean simular = !modoActuar;

        ObjectNode s = mapper.createObjectNode();
        s.put("modo", modoActuar ? "ACTUAR" : "OBSERVAR (las acciones se simulan)");

        // 1. Reservas web pendientes de pago
        ArrayNode pendientes = s.putArray("reservas_pendientes_de_pago");
        citaRepository.findByOrigenAndFechaGreaterThanEqualAndEstadoNotOrderByFechaAscHoraAsc("WEB", hoy, EstadoCita.CANCELADA)
                .stream()
                .filter(c -> c.getEstado() == EstadoCita.PENDIENTE)
                .filter(c -> AgenteOperativoHerramientas.inicioCita(c).isAfter(ahora))
                .forEach(c -> {
                    ObjectNode n = base(c);
                    n.put("horas_desde_reserva", AgenteOperativoHerramientas.horasDesdeReserva(c));
                    n.put("horas_hasta_cita", Duration.between(ahora, AgenteOperativoHerramientas.inicioCita(c)).toHours());
                    n.put("tiene_email", AgenteOperativoHerramientas.tieneEmail(c));
                    accionRepository.findFirstByTipoAndCitaIdAndSimuladaOrderByFechaHoraDesc(
                                    AgenteAccion.Tipo.RECORDATORIO_PAGO, c.getId(), simular)
                            .ifPresentOrElse(
                                    a -> n.put("recordatorio_pago_hace_horas", Duration.between(a.getFechaHora(), ahora).toHours()),
                                    () -> n.put("recordatorio_pago_enviado", false));
                    if (accionRepository.existsByTipoAndCitaIdAndSimulada(AgenteAccion.Tipo.ANULACION_IMPAGO, c.getId(), simular))
                        return; // en modo OBSERVAR ya "se anuló": no volver a proponerla
                    pendientes.add(n);
                });

        // 2. Citas de hoy cuyo cliente no ha llegado (≥15 min tarde)
        ArrayNode sinLlegar = s.putArray("clientes_sin_llegar_hoy");
        citaRepository.findCitasDeHoy(hoy).stream()
                .filter(c -> c.getEstado() == EstadoCita.CONFIRMADA || c.getEstado() == EstadoCita.PENDIENTE)
                .filter(c -> c.getHoraLlegada() == null)
                .filter(c -> !ahora.isBefore(AgenteOperativoHerramientas.inicioCita(c)
                        .plusMinutes(AgenteOperativoHerramientas.MINUTOS_CORTESIA_NO_PRESENTADO)))
                .filter(c -> !accionRepository.existsByTipoAndCitaIdAndSimulada(AgenteAccion.Tipo.NO_PRESENTADO, c.getId(), simular))
                .forEach(c -> {
                    ObjectNode n = base(c);
                    n.put("minutos_de_retraso", Duration.between(AgenteOperativoHerramientas.inicioCita(c), ahora).toMinutes());
                    sinLlegar.add(n);
                });

        // 3. No presentados recientes, con email y sin email de recuperación
        ArrayNode recuperables = s.putArray("no_presentados_recientes");
        citaRepository.findCitasBetweenDates(hoy.minusDays(AgenteOperativoHerramientas.DIAS_MAX_RECUPERACION), hoy.minusDays(1)).stream()
                .filter(c -> c.getEstado() == EstadoCita.NO_PRESENTADO)
                .filter(AgenteOperativoHerramientas::tieneEmail)
                .filter(c -> !bajas.estaDeBaja(c.getEmail()))   // quien se dio de baja ni siquiera llega a la IA
                .filter(c -> !accionRepository.existsByTipoAndCitaIdAndSimulada(AgenteAccion.Tipo.RECUPERACION, c.getId(), simular))
                .forEach(c -> recuperables.add(base(c)));

        // Avisos ya enviados hoy al dueño: para que no repita el mismo aviso cada media hora
        ArrayNode avisos = s.putArray("avisos_al_dueno_ya_enviados_hoy");
        accionRepository.findByFechaHoraGreaterThanEqualOrderByFechaHoraAsc(hoy.atStartOfDay()).stream()
                .filter(a -> a.getTipo() == AgenteAccion.Tipo.AVISO_DUENO && a.getSimulada() == simular)
                .forEach(a -> avisos.add(a.getDetalle()));

        s.put("total_casos", pendientes.size() + sinLlegar.size() + recuperables.size());
        return s;
    }

    // =====================================================================
    // INFORME DIARIO
    // =====================================================================

    @Scheduled(cron = "${app.agente.autonomo.informe-cron:0 30 15 * * MON-SAT}", zone = "Europe/Madrid")
    public void informeProgramado() {
        if (habilitado) enviarInforme();
    }

    public String enviarInforme() {
        String destino = herramientas.getEmailDueno();
        if (destino == null || destino.isBlank()) return "No hay email del dueño configurado";

        ObjectNode datos = datosInforme();
        String texto;
        try {
            if (!client.estaConfigurado()) throw new IllegalStateException("IA no configurada");
            ArrayNode mensajes = mapper.createArrayNode();
            ObjectNode m = mensajes.addObject();
            m.put("role", "user");
            m.put("content", mapper.writerWithDefaultPrettyPrinter().writeValueAsString(datos));
            texto = texto(client.crearMensaje(SYSTEM_INFORME, contextoFecha(), null, mensajes, 1500).path("content"));
        } catch (Exception e) {
            log.warn("Informe sin IA ({}), se envía en bruto", e.getMessage());
            texto = informeEnBruto(datos);
        }
        texto = conClientesDelInforme(texto, datos);

        String fecha = LocalDate.now(ZONA).format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));
        Context ctx = herramientas.contextoBase("Informe del día " + fecha, "Antonio", texto, Map.of(),
                modoActuar ? null : "El agente está en modo OBSERVAR: no ha ejecutado ninguna acción, solo las ha simulado.",
                null, null);
        emailService.enviarEmailPersonalizado(destino, "Informe diario del lavadero — " + fecha, "emails/agente-mensaje", ctx);
        accionRepository.save(new AgenteAccion(AgenteOperativoHerramientas.ahora(), AgenteAccion.Tipo.INFORME, null,
                "Informe enviado a " + destino, false));
        return texto;
    }

    ObjectNode datosInforme() {
        LocalDate hoy = LocalDate.now(ZONA);
        ObjectNode d = mapper.createObjectNode();
        d.put("fecha", DateTimeFormatUtils.formatearFechaCompleta(hoy));
        d.put("modo_agente", modoActuar ? "ACTUAR" : "OBSERVAR (acciones simuladas)");

        List<Cita> deHoy = citaRepository.findCitasDeHoy(hoy);
        ObjectNode resumen = d.putObject("hoy");
        resumen.put("total_citas", deHoy.size());
        Map<String, Long> porEstado = deHoy.stream().collect(Collectors.groupingBy(
                c -> c.getEstado().getDescripcion(), TreeMap::new, Collectors.counting()));
        resumen.set("por_estado", mapper.valueToTree(porEstado));
        resumen.put("ingresos_estimados_completadas_eur", deHoy.stream()
                .filter(c -> c.getEstado() == EstadoCita.COMPLETADA)
                .mapToDouble(c -> c.getTipoLavado().getPrecio()).sum());
        ArrayNode noPres = resumen.putArray("no_presentados");
        deHoy.stream().filter(c -> c.getEstado() == EstadoCita.NO_PRESENTADO).forEach(c -> noPres.add(base(c)));

        ArrayNode sinPagar = d.putArray("reservas_web_sin_pagar");
        citaRepository.findByOrigenAndFechaGreaterThanEqualAndEstadoNotOrderByFechaAscHoraAsc("WEB", hoy, EstadoCita.CANCELADA)
                .stream().filter(c -> c.getEstado() == EstadoCita.PENDIENTE)
                .forEach(c -> sinPagar.add(base(c)));

        d.put("citas_completadas_sin_facturar", citaRepository.findCitasCompletadasSinFacturar().size());

        LocalDate manana = siguienteDiaLaborable(hoy);
        ObjectNode m = d.putObject("proximo_dia");
        m.put("fecha", DateTimeFormatUtils.formatearFechaCompleta(manana));
        ArrayNode agenda = m.putArray("citas");
        citaRepository.findCitasDeHoy(manana).stream()
                .filter(c -> c.getEstado() != EstadoCita.CANCELADA)
                .forEach(c -> agenda.add(base(c)));

        ArrayNode acciones = d.putArray("acciones_agente_hoy");
        accionRepository.findByFechaHoraGreaterThanEqualOrderByFechaHoraAsc(hoy.atStartOfDay()).stream()
                .filter(a -> a.getTipo() != AgenteAccion.Tipo.INFORME)
                .forEach(a -> {
                    ObjectNode n = acciones.addObject();
                    n.put("hora", a.getFechaHora().toLocalTime().withSecond(0).toString());
                    n.put("tipo", a.getTipo().name());
                    if (a.getCitaId() != null) n.put("numero_reserva", a.getCitaId());
                    n.put("simulada", a.getSimulada());
                    n.put("detalle", a.getDetalle());
                });
        return d;
    }

    /** Pone nombre y teléfono a las citas del informe; las que el texto no nombra se listan al final. */
    private String conClientesDelInforme(String texto, ObjectNode datos) {
        String resultado = herramientas.conClientes(texto);
        Set<Long> ids = new LinkedHashSet<>();
        for (JsonNode lista : List.of(datos.path("hoy").path("no_presentados"),
                datos.path("reservas_web_sin_pagar"), datos.path("proximo_dia").path("citas"))) {
            lista.forEach(n -> ids.add(n.path("numero_reserva").asLong()));
        }
        String faltan = citaRepository.findAllById(ids).stream()
                .filter(c -> !resultado.contains(AgenteOperativoHerramientas.contacto(c)))
                .map(c -> "- Reserva " + c.getId() + ": " + AgenteOperativoHerramientas.contacto(c))
                .collect(Collectors.joining("\n"));
        return faltan.isEmpty() ? resultado : resultado + "\n\nCLIENTES\n" + faltan;
    }

    private String informeEnBruto(ObjectNode datos) {
        try {
            return "No se ha podido redactar el informe con IA. Datos del día:\n\n"
                    + mapper.writerWithDefaultPrettyPrinter().writeValueAsString(datos);
        } catch (Exception e) {
            return "No se ha podido generar el informe.";
        }
    }

    // =====================================================================
    // HELPERS
    // =====================================================================

    /** Lo que la IA sabe de una cita. Sin nombre, teléfono ni email: no debe recibir datos de contacto. */
    private ObjectNode base(Cita c) {
        ObjectNode n = mapper.createObjectNode();
        n.put("numero_reserva", c.getId());
        n.put("servicio", c.getTipoLavado().getDescripcion());
        n.put("precio_eur", c.getTipoLavado().getPrecio());
        n.put("fecha", DateTimeFormatUtils.formatearFechaCompleta(c.getFecha()));
        n.put("hora", DateTimeFormatUtils.formatearHoraCorta(c.getHora()));
        n.put("estado", c.getEstado().getDescripcion());
        return n;
    }

    private static LocalDate siguienteDiaLaborable(LocalDate d) {
        LocalDate s = d.plusDays(1);
        return s.getDayOfWeek() == java.time.DayOfWeek.SUNDAY ? s.plusDays(1) : s;
    }

    private String contextoFecha() {
        LocalDateTime a = LocalDateTime.now(ZONA);
        return "Ahora en Córdoba: " + a.getDayOfWeek().getDisplayName(TextStyle.FULL, ES) + " "
                + a.format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")) + ".";
    }

    private static String texto(JsonNode contenido) {
        StringBuilder sb = new StringBuilder();
        for (JsonNode b : contenido) {
            if ("text".equals(b.path("type").asText())) {
                if (!sb.isEmpty()) sb.append("\n");
                sb.append(b.path("text").asText());
            }
        }
        return sb.toString().trim();
    }

    public List<AgenteAccion> ultimasAcciones() {
        return accionRepository.findTop100ByOrderByFechaHoraDesc();
    }
}
