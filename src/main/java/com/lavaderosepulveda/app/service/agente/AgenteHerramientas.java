package com.lavaderosepulveda.app.service.agente;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lavaderosepulveda.app.model.cita.Cita;
import com.lavaderosepulveda.app.model.cita.DiaCerrado;
import com.lavaderosepulveda.app.model.cita.HorarioDiaSemana;
import com.lavaderosepulveda.app.model.enums.EstadoCita;
import com.lavaderosepulveda.app.model.enums.TipoLavado;
import com.lavaderosepulveda.app.repository.cita.DiaCerradoRepository;
import com.lavaderosepulveda.app.repository.cita.HorarioDiaSemanaRepository;
import com.lavaderosepulveda.app.security.CitaRateLimiter;
import com.lavaderosepulveda.app.service.cita.CitaService;
import com.lavaderosepulveda.app.service.cita.HorarioService;
import com.lavaderosepulveda.app.util.DateTimeFormatUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Herramientas que el agente IA puede usar.
 * Todas pasan por los servicios existentes (CitaService, HorarioService),
 * así que las reglas de negocio (capacidad, tapicería, días cerrados...)
 * son exactamente las mismas que en el formulario web.
 */
@Component
public class AgenteHerramientas {

    private static final Logger log = LoggerFactory.getLogger(AgenteHerramientas.class);
    private static final ZoneId ZONA = ZoneId.of("Europe/Madrid");
    private static final int MAX_DIAS_ANTELACION = 60;
    private static final int MAX_RESERVAS_POR_CONVERSACION = 2;
    private static final Pattern TELEFONO_ES = Pattern.compile("^[6789]\\d{8}$");
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final ObjectMapper mapper;
    private final CitaService citaService;
    private final HorarioService horarioService;
    private final DiaCerradoRepository diaCerradoRepository;
    private final HorarioDiaSemanaRepository horarioDiaSemanaRepository;
    private final CitaRateLimiter citaRateLimiter;

    public AgenteHerramientas(ObjectMapper mapper, CitaService citaService, HorarioService horarioService,
                              DiaCerradoRepository diaCerradoRepository,
                              HorarioDiaSemanaRepository horarioDiaSemanaRepository,
                              CitaRateLimiter citaRateLimiter) {
        this.mapper = mapper;
        this.citaService = citaService;
        this.horarioService = horarioService;
        this.diaCerradoRepository = diaCerradoRepository;
        this.horarioDiaSemanaRepository = horarioDiaSemanaRepository;
        this.citaRateLimiter = citaRateLimiter;
    }

    /** Datos de la petición que el modelo NO controla. */
    public record Contexto(String ip, ConversacionStore.Conversacion conversacion) {}

    // =====================================================================
    // DEFINICIÓN DE HERRAMIENTAS (lo que ve el modelo)
    // =====================================================================

    public ArrayNode definiciones() {
        ArrayNode tools = mapper.createArrayNode();

        tools.add(tool("listar_servicios",
                "Devuelve los servicios del lavadero con su código, precio (IVA incluido) y duración en minutos. "
                        + "Úsala antes de dar precios o de crear una reserva para conocer el código exacto del servicio.",
                schema()));

        tools.add(tool("consultar_horario",
                "Devuelve el horario de apertura semanal y los días cerrados (festivos, vacaciones) de los próximos 60 días.",
                schema()));

        ObjectNode dispo = schema();
        prop(dispo, "fecha", "string", "Fecha en formato YYYY-MM-DD");
        prop(dispo, "codigo_servicio", "string",
                "Opcional. Código del servicio (de listar_servicios). Necesario para tapicerías, que ocupan 2-3 horas.");
        required(dispo, "fecha");
        tools.add(tool("consultar_disponibilidad",
                "Devuelve las horas libres para reservar en una fecha concreta. Úsala siempre antes de proponer horas.",
                dispo));

        ObjectNode crear = schema();
        prop(crear, "nombre", "string", "Nombre y apellido del cliente");
        prop(crear, "telefono", "string", "Teléfono móvil español de 9 cifras");
        prop(crear, "email", "string", "Email del cliente para enviarle la confirmación. Opcional pero recomendado.");
        prop(crear, "modelo_vehiculo", "string", "Marca y modelo del vehículo, p. ej. 'Seat León'");
        prop(crear, "codigo_servicio", "string", "Código exacto del servicio (de listar_servicios)");
        prop(crear, "fecha", "string", "Fecha YYYY-MM-DD");
        prop(crear, "hora", "string", "Hora HH:mm, una de las devueltas por consultar_disponibilidad");
        ObjectNode conf = ((ObjectNode) crear.get("properties")).putObject("confirmado_por_cliente");
        conf.put("type", "boolean");
        conf.put("description", "true solo si el cliente ha confirmado EXPLÍCITAMENTE en su último mensaje el resumen de la reserva, "
                + "que debe incluir el aviso de la Política de Privacidad");
        required(crear, "nombre", "telefono", "modelo_vehiculo", "codigo_servicio", "fecha", "hora", "confirmado_por_cliente");
        tools.add(tool("crear_reserva",
                "Crea la reserva. Solo llamarla después de mostrar al cliente un resumen (servicio, precio, fecha, hora, "
                        + "nombre, teléfono, vehículo) y de que el cliente lo confirme expresamente.",
                crear));

        ObjectNode consultar = schema();
        prop(consultar, "numero_reserva", "integer", "Número de reserva");
        prop(consultar, "telefono", "string", "Teléfono con el que se hizo la reserva");
        required(consultar, "numero_reserva", "telefono");
        tools.add(tool("consultar_reserva",
                "Consulta el estado de una reserva. Requiere número de reserva y el teléfono con el que se hizo.",
                consultar));

        ObjectNode cancelar = schema();
        prop(cancelar, "numero_reserva", "integer", "Número de reserva");
        prop(cancelar, "telefono", "string", "Teléfono con el que se hizo la reserva");
        prop(cancelar, "motivo", "string", "Motivo de la cancelación, si el cliente lo da");
        required(cancelar, "numero_reserva", "telefono");
        tools.add(tool("cancelar_reserva",
                "Anula una reserva PENDIENTE de pago. Solo tras confirmación expresa del cliente. "
                        + "Las reservas ya pagadas no se anulan aquí: hay que llamar al lavadero.",
                cancelar));

        return tools;
    }

    // =====================================================================
    // EJECUCIÓN
    // =====================================================================

    public String ejecutar(String nombre, JsonNode input, Contexto ctx) {
        try {
            Object resultado = switch (nombre) {
                case "listar_servicios"         -> listarServicios();
                case "consultar_horario"        -> consultarHorario();
                case "consultar_disponibilidad" -> consultarDisponibilidad(input);
                case "crear_reserva"            -> crearReserva(input, ctx);
                case "consultar_reserva"        -> consultarReserva(input);
                case "cancelar_reserva"         -> cancelarReserva(input);
                default -> error("Herramienta desconocida: " + nombre);
            };
            return mapper.writeValueAsString(resultado);
        } catch (Exception e) {
            log.warn("Error ejecutando herramienta {}: {}", nombre, e.getMessage());
            return "{\"error\":\"" + limpiar(e.getMessage()) + "\"}";
        }
    }

    private ArrayNode listarServicios() {
        ArrayNode lista = mapper.createArrayNode();
        for (TipoLavado t : TipoLavado.values()) {
            ObjectNode s = lista.addObject();
            s.put("codigo", t.name());
            s.put("descripcion", t.getDescripcion());
            s.put("categoria", t.getLabel());
            s.put("precio_eur", t.getPrecio());
            s.put("duracion_min", t.getDuracion());
        }
        return lista;
    }

    private ObjectNode consultarHorario() {
        ObjectNode r = mapper.createObjectNode();
        ArrayNode semana = r.putArray("horario_semanal");
        for (HorarioDiaSemana h : horarioDiaSemanaRepository.findAllByOrderByDiaSemanaAsc()) {
            ObjectNode d = semana.addObject();
            d.put("dia", h.getDiaSemana().getDisplayName());
            boolean abierto = Boolean.TRUE.equals(h.getActivo()) && h.getAperturaMañana() != null;
            d.put("abierto", abierto);
            if (abierto) {
                d.put("apertura", h.getAperturaMañana().toString());
                d.put("cierre", h.getCierreMañana() != null ? h.getCierreMañana().toString() : null);
                if (h.getAperturaTarde() != null && h.getCierreTarde() != null) {
                    d.put("apertura_tarde", h.getAperturaTarde().toString());
                    d.put("cierre_tarde", h.getCierreTarde().toString());
                }
            }
        }
        LocalDate hoy = LocalDate.now(ZONA);
        ArrayNode cerrados = r.putArray("dias_cerrados_proximos");
        for (DiaCerrado dc : diaCerradoRepository.findByRango(hoy, hoy.plusDays(MAX_DIAS_ANTELACION))) {
            ObjectNode c = cerrados.addObject();
            c.put("fecha", dc.getFecha().toString());
            if (dc.getMotivo() != null) c.put("motivo", dc.getMotivo());
        }
        return r;
    }

    private ObjectNode consultarDisponibilidad(JsonNode in) {
        LocalDate fecha = parseFecha(texto(in, "fecha"));
        validarRangoFecha(fecha);

        ObjectNode r = mapper.createObjectNode();
        r.put("fecha", fecha.toString());
        r.put("fecha_legible", DateTimeFormatUtils.formatearFechaCompleta(fecha));

        Optional<DiaCerrado> cerrado = diaCerradoRepository.findByFecha(fecha);
        if (cerrado.isPresent()) {
            r.put("cerrado", true);
            if (cerrado.get().getMotivo() != null) r.put("motivo", cerrado.get().getMotivo());
            r.putArray("horas_libres");
            return r;
        }

        List<LocalTime> horas = citaService.obtenerHorariosDisponibles(fecha);

        String codigo = texto(in, "codigo_servicio");
        if (codigo != null && !codigo.isBlank()) {
            TipoLavado tipo = parseServicio(codigo);
            horas = horas.stream()
                    .filter(h -> horarioService.esHorarioDisponibleParaDuracion(fecha, h, tipo.getDuracion()))
                    .toList();
        }

        ArrayNode libres = r.putArray("horas_libres");
        horas.stream().distinct().sorted().forEach(h -> libres.add(DateTimeFormatUtils.formatearHoraCorta(h)));
        r.put("cerrado", false);
        return r;
    }

    private ObjectNode crearReserva(JsonNode in, Contexto ctx) {
        if (!in.path("confirmado_por_cliente").asBoolean(false)) {
            return error("Antes de reservar muestra el resumen al cliente y espera su confirmación expresa.");
        }
        if (ctx.conversacion().getReservasCreadas() >= MAX_RESERVAS_POR_CONVERSACION) {
            return error("Límite de reservas por conversación alcanzado. Para más reservas, que llame al 658 527 186.");
        }

        String nombre = obligatorio(in, "nombre");
        String telefono = normalizarTelefono(obligatorio(in, "telefono"));
        if (!TELEFONO_ES.matcher(telefono).matches()) {
            return error("Teléfono no válido. Debe ser un número español de 9 cifras.");
        }
        String email = texto(in, "email");
        if (email != null && !email.isBlank() && !EMAIL.matcher(email.trim()).matches()) {
            return error("Email no válido.");
        }
        String modelo = obligatorio(in, "modelo_vehiculo");
        TipoLavado tipo = parseServicio(obligatorio(in, "codigo_servicio"));
        LocalDate fecha = parseFecha(obligatorio(in, "fecha"));
        validarRangoFecha(fecha);
        LocalTime hora = parseHora(obligatorio(in, "hora"));

        if (!horarioService.esHorarioDisponibleParaDuracion(fecha, hora, tipo.getDuracion())) {
            return error("Esa hora ya no está disponible. Vuelve a consultar la disponibilidad.");
        }

        // Mismo límite que el formulario web, por IP
        if (!citaRateLimiter.intentoPermitido(ctx.ip())) {
            return error("Demasiadas reservas seguidas desde esta conexión. Inténtalo más tarde o llama al 658 527 186.");
        }

        Cita cita = new Cita();
        cita.setNombre(recortar(nombre, 100));
        cita.setTelefono(telefono);
        cita.setEmail(email != null && !email.isBlank() ? email.trim() : null);
        cita.setModeloVehiculo(recortar(modelo, 100));
        cita.setTipoLavado(tipo);
        cita.setFecha(fecha);
        cita.setHora(hora);
        // Igual que una reserva del formulario: pendiente hasta que llegue el Bizum
        cita.setEstado(EstadoCita.PENDIENTE);
        cita.setPagoAdelantado(false);
        cita.setOrigen("WEB");
        cita.setObservaciones("[Reserva creada por el asistente IA de la web]");
        // El resumen que confirma el cliente incluye el aviso de la Política de Privacidad
        cita.setPrivacidadAceptadaEn(java.time.LocalDateTime.now());

        Cita guardada = citaService.crearCita(cita);
        ctx.conversacion().sumarReserva();
        log.info("Agente IA: reserva {} creada para {} el {} a las {}", guardada.getId(), fecha, hora, tipo);

        double senal = Math.round(tipo.getPrecio() * 0.5 * 100.0) / 100.0;
        ObjectNode r = mapper.createObjectNode();
        r.put("ok", true);
        r.put("numero_reserva", guardada.getId());
        r.put("estado", "PENDIENTE de pago");
        r.put("servicio", tipo.getDescripcion());
        r.put("precio_eur", tipo.getPrecio());
        r.put("fecha_legible", DateTimeFormatUtils.formatearFechaCompleta(fecha));
        r.put("hora", DateTimeFormatUtils.formatearHoraCorta(hora));
        r.put("senal_bizum_eur", senal);
        r.put("bizum_numero", "658 527 186");
        r.put("bizum_concepto", "Reserva " + guardada.getId());
        r.put("plazo_pago", "24 horas; si no se recibe, la reserva puede anularse");
        r.put("email_confirmacion_enviado", cita.getEmail() != null);
        return r;
    }

    private ObjectNode consultarReserva(JsonNode in) {
        Cita cita = buscarReservaVerificada(in);
        ObjectNode r = mapper.createObjectNode();
        r.put("numero_reserva", cita.getId());
        r.put("estado", cita.getEstado().getDescripcion());
        r.put("servicio", cita.getTipoLavado().getDescripcion());
        r.put("fecha_legible", DateTimeFormatUtils.formatearFechaCompleta(cita.getFecha()));
        r.put("hora", DateTimeFormatUtils.formatearHoraCorta(cita.getHora()));
        r.put("pagada", Boolean.TRUE.equals(cita.isPagoAdelantado()));
        return r;
    }

    private ObjectNode cancelarReserva(JsonNode in) {
        Cita cita = buscarReservaVerificada(in);
        if (cita.getEstado() != EstadoCita.PENDIENTE) {
            return error("La reserva está en estado '" + cita.getEstado().getDescripcion()
                    + "'. Solo se pueden anular aquí las reservas pendientes de pago; para el resto, llamar al 658 527 186.");
        }
        String motivo = texto(in, "motivo");
        citaService.cancelarCita(cita.getId(),
                "Anulada por el cliente desde el asistente IA" + (motivo != null ? ": " + recortar(motivo, 200) : ""));
        ObjectNode r = mapper.createObjectNode();
        r.put("ok", true);
        r.put("numero_reserva", cita.getId());
        r.put("estado", "Cancelada");
        return r;
    }

    // =====================================================================
    // HELPERS
    // =====================================================================

    /** Devuelve la cita solo si número y teléfono coinciden (no revela si el número existe). */
    private Cita buscarReservaVerificada(JsonNode in) {
        long id = in.path("numero_reserva").asLong(-1);
        String tel = normalizarTelefono(obligatorio(in, "telefono"));
        return citaService.obtenerCitaPorId(id)
                .filter(c -> normalizarTelefono(c.getTelefono()).equals(tel))
                .orElseThrow(() -> new IllegalArgumentException(
                        "No hay ninguna reserva con ese número y ese teléfono."));
    }

    private void validarRangoFecha(LocalDate fecha) {
        LocalDate hoy = LocalDate.now(ZONA);
        if (fecha.isBefore(hoy)) throw new IllegalArgumentException("La fecha ya ha pasado.");
        if (fecha.isAfter(hoy.plusDays(MAX_DIAS_ANTELACION)))
            throw new IllegalArgumentException("Solo se puede reservar con un máximo de 60 días de antelación.");
    }

    private TipoLavado parseServicio(String codigo) {
        try {
            return TipoLavado.valueOf(codigo.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Código de servicio desconocido: " + codigo + ". Usa listar_servicios.");
        }
    }

    private LocalDate parseFecha(String s) {
        try {
            return LocalDate.parse(s.trim());
        } catch (DateTimeParseException | NullPointerException e) {
            throw new IllegalArgumentException("Fecha no válida, usa YYYY-MM-DD.");
        }
    }

    private LocalTime parseHora(String s) {
        try {
            return LocalTime.parse(s.trim().length() == 4 ? "0" + s.trim() : s.trim());
        } catch (DateTimeParseException e) {
            throw new IllegalArgumentException("Hora no válida, usa HH:mm.");
        }
    }

    private static String normalizarTelefono(String t) {
        if (t == null) return "";
        String d = t.replaceAll("\\D", "");
        if (d.startsWith("0034")) d = d.substring(4);
        else if (d.startsWith("34") && d.length() == 11) d = d.substring(2);
        return d;
    }

    private static String texto(JsonNode in, String campo) {
        JsonNode n = in.get(campo);
        return (n == null || n.isNull()) ? null : n.asText();
    }

    private static String obligatorio(JsonNode in, String campo) {
        String v = texto(in, campo);
        if (v == null || v.isBlank()) throw new IllegalArgumentException("Falta el dato: " + campo);
        return v.trim();
    }

    private static String recortar(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max);
    }

    private static String limpiar(String s) {
        return s == null ? "Error interno" : s.replace("\"", "'").replace("\\", "");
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

    private ObjectNode schema() {
        ObjectNode s = mapper.createObjectNode();
        s.put("type", "object");
        s.putObject("properties");
        return s;
    }

    private void prop(ObjectNode schema, String name, String type, String desc) {
        ObjectNode p = ((ObjectNode) schema.get("properties")).putObject(name);
        p.put("type", type);
        p.put("description", desc);
    }

    private void required(ObjectNode schema, String... campos) {
        ArrayNode r = schema.putArray("required");
        for (String c : campos) r.add(c);
    }
}
