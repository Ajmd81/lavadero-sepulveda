package com.lavaderosepulveda.app.service.cita;


import com.lavaderosepulveda.app.service.notification.EmailService;

import com.lavaderosepulveda.app.dto.cliente.ClienteEstadisticaDTO;
import com.lavaderosepulveda.app.exception.CancelacionNoPermitidaException;
import com.lavaderosepulveda.app.exception.HorarioOcupadoException;

import com.lavaderosepulveda.app.model.cita.Cita;
import com.lavaderosepulveda.app.model.enums.EstadoCita;

import com.lavaderosepulveda.app.model.enums.TipoLavado;

import com.lavaderosepulveda.app.repository.cita.CitaRepository;
import com.lavaderosepulveda.app.util.DateTimeFormatUtils;

import com.lavaderosepulveda.app.repository.cita.DiaCerradoRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.DayOfWeek;
import java.time.ZoneId;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class CitaService {

    private static final Logger log = LoggerFactory.getLogger(CitaService.class);

    /** Railway corre en UTC: todas las fechas/horas "de ahora" se calculan en hora de España */
    private static final ZoneId ZONA_ESPANA = ZoneId.of("Europe/Madrid");

    private static LocalDate hoy()   { return LocalDate.now(ZONA_ESPANA); }
    private static LocalTime ahora() { return LocalTime.now(ZONA_ESPANA).withNano(0); }

    @Autowired private CitaRepository citaRepository;
    @Autowired private HorarioService horarioService;
    @Autowired private DiaCerradoRepository diasCerradoRepository;

    @Autowired(required = false)
    private EmailService emailService;

    public Cita crearCita(Cita cita) {
        if (cita == null) throw new IllegalArgumentException("La cita no puede ser nula");

        // Normalizar duración según tipo antes de validar y guardar
        normalizarDuracion(cita);

        validarFechaHoraFutura(cita.getFecha(), cita.getHora());
        validarDiaCerrado(cita.getFecha());
        validarDisponibilidadHorario(cita);

        Cita citaGuardada = citaRepository.save(cita);

        if (emailService != null) {
            log.info("VERIFICANDO EmailService disponible. Email de cita: {}", citaGuardada.getEmail());
            if (citaGuardada.getEmail() != null && !citaGuardada.getEmail().isBlank()) {
                log.info("ENVIANDO email de confirmación para cita {}", citaGuardada.getId());
                emailService.enviarEmailConfirmacion(citaGuardada.getId())
                        .thenRun(() -> {
                            marcarConfirmacionEnviada(citaGuardada.getId());
                            log.info("OK: Email de confirmacion enviado exitosamente para cita {}", citaGuardada.getId());
                        })
                        .exceptionally(throwable -> {
                            log.error("ERROR: Fallo al enviar email para cita {}: {}",
                                    citaGuardada.getId(), throwable.getMessage(), throwable);
                            return null;
                        });
            } else {
                log.warn("AVISO: Email vacio para cita {}: '{}'", citaGuardada.getId(), citaGuardada.getEmail());
            }
        } else {
            log.error("ERROR: EmailService es NULL");
        }

        return citaGuardada;
    }

    public List<Cita> obtenerTodasLasCitas() {
        return citaRepository.findAll().stream()
                .sorted(Comparator.comparing(Cita::getFecha).reversed().thenComparing(Cita::getHora).reversed())
                .collect(Collectors.toList());
    }

    public Optional<Cita> obtenerCitaPorId(Long id) {
        if (id == null) throw new IllegalArgumentException("El ID no puede ser nulo");
        return citaRepository.findById(id);
    }

    public Cita actualizarCita(Long id, Cita citaActualizada) {
        if (id == null || citaActualizada == null)
            throw new IllegalArgumentException("El ID y la cita no pueden ser nulos");

        // Normalizar duración según tipo antes de validar
        normalizarDuracion(citaActualizada);

        return citaRepository.findById(id)
                .map(citaExistente -> {
                    citaExistente.setNombre(citaActualizada.getNombre());
                    citaExistente.setEmail(citaActualizada.getEmail());
                    citaExistente.setTelefono(citaActualizada.getTelefono());
                    citaExistente.setModeloVehiculo(citaActualizada.getModeloVehiculo());
                    citaExistente.setTipoLavado(citaActualizada.getTipoLavado());
                    citaExistente.setDuracionEstimada(citaActualizada.getDuracionEstimada());

                    boolean cambioFechaHora = !citaExistente.getFecha().equals(citaActualizada.getFecha()) ||
                            !citaExistente.getHora().equals(citaActualizada.getHora());

                    if (cambioFechaHora) {
                        validarFechaHoraFutura(citaActualizada.getFecha(), citaActualizada.getHora());
                        validarDiaCerrado(citaActualizada.getFecha());
                        validarDisponibilidadHorario(citaActualizada);
                        citaExistente.setFecha(citaActualizada.getFecha());
                        citaExistente.setHora(citaActualizada.getHora());
                    }

                    return citaRepository.save(citaExistente);
                })
                .orElseThrow(() -> new RuntimeException("Cita no encontrada con ID: " + id));
    }

    private void validarDiaCerrado(LocalDate fecha) {
        if (diasCerradoRepository.existsByFecha(fecha)) {
            throw new RuntimeException(
                    "El lavadero está cerrado el " + fecha + ". No se pueden crear citas en días cerrados.");
        }
    }

    public void eliminarCita(Long id) {
        if (id == null) throw new IllegalArgumentException("El ID no puede ser nulo");
        if (!citaRepository.existsById(id))
            throw new RuntimeException("No se encontró la cita con ID: " + id);
        citaRepository.deleteById(id);
    }

    public List<Cita> obtenerCitasPorFecha(LocalDate fecha) {
        if (fecha == null) throw new IllegalArgumentException("La fecha no puede ser nula");
        return citaRepository.findByFecha(fecha).stream()
                .sorted(Comparator.comparing(Cita::getHora))
                .collect(Collectors.toList());
    }

    public List<Cita> obtenerCitasPorTelefono(String telefono) {
        if (telefono == null || telefono.trim().isEmpty())
            throw new IllegalArgumentException("El teléfono no puede estar vacío");
        return citaRepository.findByTelefono(telefono.trim()).stream()
                .sorted(Comparator.comparing(Cita::getFecha).reversed().thenComparing(Cita::getHora).reversed())
                .collect(Collectors.toList());
    }

    public Map<String, List<Cita>> obtenerCitasAgrupadasPorFechaFormateada() {
        List<Cita> todasLasCitas = obtenerTodasLasCitas();
        Map<LocalDate, List<Cita>> citasPorFecha = todasLasCitas.stream()
                .collect(Collectors.groupingBy(
                        Cita::getFecha,
                        () -> new TreeMap<>(Collections.reverseOrder()),
                        Collectors.collectingAndThen(Collectors.toList(), lista -> {
                            lista.sort(Comparator.comparing(Cita::getHora));
                            return lista;
                        })));

        Map<String, List<Cita>> citasFormateadas = new LinkedHashMap<>();
        citasPorFecha.forEach((fecha, citas) ->
                citasFormateadas.put(DateTimeFormatUtils.formatearFechaCompleta(fecha), citas));
        return citasFormateadas;
    }

    /**
     * Horarios libres para una fecha.
     * - Fecha pasada: ninguno.
     * - Hoy: solo las horas posteriores a la hora actual (hora de España).
     */
    public List<LocalTime> obtenerHorariosDisponibles(LocalDate fecha) {
        if (fecha == null) throw new IllegalArgumentException("La fecha no puede ser nula");

        LocalDate hoy = hoy();
        if (fecha.isBefore(hoy)) {
            return List.of();
        }

        List<LocalTime> horarios = horarioService.obtenerHorariosDisponibles(fecha);
        if (horarios == null) {
            return List.of();
        }

        if (fecha.isEqual(hoy)) {
            LocalTime ahora = ahora();
            return horarios.stream()
                    .filter(h -> h.isAfter(ahora))
                    .collect(Collectors.toList());
        }
        return horarios;
    }

    public boolean existeCitaEnFechaHora(LocalDate fecha, LocalTime hora) {
        if (fecha == null || hora == null) return false;
        return citaRepository.existsByFechaAndHora(fecha, hora);
    }

    public List<Cita> obtenerCitasEnRango(LocalDate fechaInicio, LocalDate fechaFin) {
        if (fechaInicio == null || fechaFin == null)
            throw new IllegalArgumentException("Las fechas de inicio y fin no pueden ser nulas");
        if (fechaInicio.isAfter(fechaFin))
            throw new IllegalArgumentException("La fecha de inicio no puede ser posterior a la fecha fin");
        return citaRepository.findCitasBetweenDates(fechaInicio, fechaFin);
    }

    public List<Cita> obtenerProximasCitas(int dias) {
        LocalDate hoy = hoy();
        return obtenerCitasEnRango(hoy, hoy.plusDays(dias));
    }

    public List<Cita> obtenerCitasPorEstado(EstadoCita estado) {
        if (estado == null) throw new IllegalArgumentException("El estado no puede ser nulo");
        return citaRepository.findByEstadoOrderByFechaDescHoraDesc(estado);
    }

    public List<Cita> obtenerCitasPendientes()                  { return citaRepository.findCitasPendientes(); }
    public List<Cita> obtenerCitasCompletadasSinFacturar()      { return citaRepository.findCitasCompletadasSinFacturar(); }
    public List<Cita> obtenerCitasDeHoy()                       { return citaRepository.findCitasDeHoy(hoy()); }
    public List<Cita> obtenerCitasEnProceso()                   { return citaRepository.findCitasEnProceso(); }

    public List<Cita> obtenerCitasPorClienteId(Long clienteId) {
        if (clienteId == null) throw new IllegalArgumentException("El ID del cliente no puede ser nulo");
        return citaRepository.findByClienteIdOrderByFechaDescHoraDesc(clienteId);
    }

    public Page<Cita> obtenerCitasPaginadas(Pageable pageable) {
        return citaRepository.findAll(pageable);
    }

    @Transactional
    public Cita cambiarEstado(Long id, EstadoCita nuevoEstado) {
        if (id == null || nuevoEstado == null)
            throw new IllegalArgumentException("El ID y el estado no pueden ser nulos");

        return citaRepository.findById(id)
                .map(cita -> {
                    EstadoCita estadoAnterior = cita.getEstado();
                    validarReactivacion(cita, nuevoEstado);
                    cita.setEstado(nuevoEstado);
                    LocalTime ahora = ahora();
                    switch (nuevoEstado) {
                        case EN_PROCESO:
                            if (cita.getHoraLlegada() == null) cita.setHoraLlegada(ahora);
                            cita.setHoraInicio(ahora);
                            break;
                        case COMPLETADA:
                            cita.setHoraFin(ahora);
                            break;
                        default:
                            break;
                    }
                    log.info("Cita {} cambió de estado: {} -> {}", id, estadoAnterior, nuevoEstado);
                    return citaRepository.save(cita);
                })
                .orElseThrow(() -> new RuntimeException("Cita no encontrada con ID: " + id));
    }

    /**
     * Una cita cancelada deja libre su hora; si se reactiva, puede que otro cliente ya la haya cogido.
     * Las de días pasados no se comprueban: ahí ya no se reserva nada.
     */
    private void validarReactivacion(Cita cita, EstadoCita nuevoEstado) {
        if (cita.getEstado() != EstadoCita.CANCELADA || nuevoEstado == EstadoCita.CANCELADA) return;
        if (cita.getFecha() == null || cita.getHora() == null || cita.getFecha().isBefore(hoy())) return;
        // Una hora fuera del horario la puso el lavadero a propósito: no compite con las reservas
        if (!horarioService.generarHorariosPorDia(cita.getFecha()).contains(cita.getHora())) return;

        int duracion = cita.getDuracionEstimada() != null ? cita.getDuracionEstimada() : 60;
        if (!horarioService.esHorarioDisponibleParaDuracion(cita.getFecha(), cita.getHora(), duracion)) {
            throw new HorarioOcupadoException(String.format(
                    "No se puede reactivar la cita: el %s a las %s ya hay otra cita.",
                    DateTimeFormatUtils.formatearFechaCorta(cita.getFecha()),
                    DateTimeFormatUtils.formatearHoraCorta(cita.getHora())));
        }
    }

    @Transactional
    public Cita cancelarCita(Long id, String motivo) {
        if (id == null) throw new IllegalArgumentException("El ID no puede ser nulo");

        return citaRepository.findById(id)
                .map(cita -> {
                    if (cita.getEstado() == EstadoCita.COMPLETADA)
                        throw new RuntimeException("No se puede cancelar una cita ya completada");

                    cita.setEstado(EstadoCita.CANCELADA);
                    if (motivo != null && !motivo.trim().isEmpty()) {
                        String obs = cita.getObservaciones() != null ? cita.getObservaciones() : "";
                        cita.setObservaciones(obs + "\n[CANCELACIÓN] " + motivo);
                    }

                    Cita citaCancelada = citaRepository.save(cita);
                    log.info("Cita {} cancelada. Motivo: {}", id, motivo);

                    if (emailService != null && citaCancelada.getEmail() != null
                            && !citaCancelada.getEmail().isBlank()) {
                        try {
                            emailService.enviarEmailCancelacion(citaCancelada, motivo);
                            log.info("Email de cancelación enviado para cita {}", id);
                        } catch (Exception e) {
                            log.warn("No se pudo enviar email de cancelación para cita {}: {}", id, e.getMessage());
                        }
                    }
                    return citaCancelada;
                })
                .orElseThrow(() -> new RuntimeException("Cita no encontrada con ID: " + id));
    }

    /** Motivos que ofrece la app al cancelar (código que envía → texto que ve el panel). */
    public static final Map<String, String> MOTIVOS_CANCELACION = Map.of(
            "NO_PUEDO_IR", "No puedo ir a esa hora",
            "OTRO_DIA", "He reservado otro día",
            "YA_NO_NECESITO", "Ya no necesito el lavado",
            "OTRO", "Otro motivo");

    /** Hasta cuántas horas antes puede cancelar el cliente desde la app; después tiene que llamar. */
    public static final int HORAS_MINIMAS_CANCELAR = 2;

    public static final int MAX_COMENTARIO_CANCELACION = 500;

    /**
     * Cancelación por el propio cliente desde la app, con la cita identificada por su UUID público.
     * Solo citas pendientes o confirmadas, hasta {@value #HORAS_MINIMAS_CANCELAR} horas antes.
     * Con «Otro motivo» el comentario es obligatorio. La hora queda libre (las canceladas no ocupan).
     * Repetir la petición sobre una cita que ya canceló el cliente no hace nada y la devuelve igual.
     *
     * @return la cita cancelada, o vacío si no existe ese UUID
     */
    @Transactional
    public Optional<Cita> cancelarPorCliente(String publicId, String codigoMotivo, String comentario) {
        String motivo = codigoMotivo != null ? MOTIVOS_CANCELACION.get(codigoMotivo) : null;
        if (motivo == null) throw new IllegalArgumentException("Elige el motivo de la cancelación.");
        String texto = comentario != null ? comentario.strip() : "";
        if (texto.length() > MAX_COMENTARIO_CANCELACION)
            throw new IllegalArgumentException("El comentario no puede pasar de " + MAX_COMENTARIO_CANCELACION + " caracteres.");
        if ("OTRO".equals(codigoMotivo) && texto.isEmpty())
            throw new IllegalArgumentException("Cuéntanos el motivo en el comentario.");

        return citaRepository.findByPublicId(publicId).map(cita -> {
            if (cita.getEstado() == EstadoCita.CANCELADA) {
                if (Boolean.TRUE.equals(cita.getCanceladaPorCliente())) return cita;
                throw new CancelacionNoPermitidaException("El lavadero ya ha cancelado esta cita.");
            }
            if (cita.getEstado() != EstadoCita.PENDIENTE && cita.getEstado() != EstadoCita.CONFIRMADA)
                throw new CancelacionNoPermitidaException("Esta cita ya no se puede cancelar.");

            LocalDateTime ahora = LocalDateTime.now(ZONA_ESPANA);
            LocalDateTime limite = LocalDateTime.of(cita.getFecha(), cita.getHora()).minusHours(HORAS_MINIMAS_CANCELAR);
            if (ahora.isAfter(limite))
                throw new CancelacionNoPermitidaException(String.format(
                        "Solo se puede cancelar desde la app hasta %d horas antes. Llámanos para cancelarla.",
                        HORAS_MINIMAS_CANCELAR));

            cita.setEstado(EstadoCita.CANCELADA);
            cita.setMotivoCancelacion(motivo);
            cita.setComentarioCancelacion(texto.isEmpty() ? null : texto);
            cita.setCanceladaPorCliente(true);
            cita.setCanceladaEn(ahora.withNano(0));
            Cita cancelada = citaRepository.save(cita);
            log.info("Cita {} cancelada por el cliente desde la app. Motivo: {}", cita.getId(), motivo);

            if (emailService != null && cancelada.getEmail() != null && !cancelada.getEmail().isBlank()) {
                try {
                    emailService.enviarEmailCancelacion(cancelada, motivo);
                } catch (Exception e) {
                    log.warn("No se pudo enviar email de cancelación para cita {}: {}", cita.getId(), e.getMessage());
                }
            }
            return cancelada;
        });
    }

    public Cita marcarNoPresentado(Long id) { return cambiarEstado(id, EstadoCita.NO_PRESENTADO); }
    public Cita confirmarCita(Long id)      { return cambiarEstado(id, EstadoCita.CONFIRMADA); }
    public Cita iniciarServicio(Long id)    { return cambiarEstado(id, EstadoCita.EN_PROCESO); }
    public Cita completarCita(Long id)      { return cambiarEstado(id, EstadoCita.COMPLETADA); }

    @Transactional
    public Cita marcarComoFacturada(Long citaId, Long facturaId) {
        return citaRepository.findById(citaId)
                .map(cita -> {
                    cita.setFacturada(true);
                    cita.setFacturaId(facturaId);
                    log.info("Cita {} marcada como facturada. Factura ID: {}", citaId, facturaId);
                    return citaRepository.save(cita);
                })
                .orElseThrow(() -> new RuntimeException("Cita no encontrada con ID: " + citaId));
    }

    @Transactional
    public Cita registrarLlegada(Long id) {
        return citaRepository.findById(id)
                .map(cita -> {
                    cita.setHoraLlegada(ahora());
                    log.info("Llegada registrada para cita {}", id);
                    return citaRepository.save(cita);
                })
                .orElseThrow(() -> new RuntimeException("Cita no encontrada con ID: " + id));
    }

    public long contarCitasHoy()                                     { return citaRepository.countByFecha(hoy()); }
    public long contarCitasPorEstado(EstadoCita estado)              { return citaRepository.countByEstado(estado); }
    public long contarCitasHoyPorEstado(EstadoCita estado) {
        return citaRepository.countByEstadoAndFecha(estado, hoy());
    }

    public Map<String, Object> obtenerResumenCitasHoy() {
        LocalDate hoy = hoy();
        Map<String, Object> resumen = new HashMap<>();
        resumen.put("total",         citaRepository.countByFecha(hoy));
        resumen.put("pendientes",    citaRepository.countByEstadoAndFecha(EstadoCita.PENDIENTE, hoy));
        resumen.put("confirmadas",   citaRepository.countByEstadoAndFecha(EstadoCita.CONFIRMADA, hoy));
        resumen.put("enProceso",     citaRepository.countByEstadoAndFecha(EstadoCita.EN_PROCESO, hoy));
        resumen.put("completadas",   citaRepository.countByEstadoAndFecha(EstadoCita.COMPLETADA, hoy));
        resumen.put("canceladas",    citaRepository.countByEstadoAndFecha(EstadoCita.CANCELADA, hoy));
        resumen.put("noPresentados", citaRepository.countByEstadoAndFecha(EstadoCita.NO_PRESENTADO, hoy));
        return resumen;
    }

    public List<Cita> obtenerCitasParaRecordatorio() {
        return citaRepository.findCitasParaRecordatorio(hoy().plusDays(1));
    }

    @Transactional
    public void marcarRecordatorioEnviado(Long citaId) {
        citaRepository.findById(citaId).ifPresent(cita -> {
            cita.setRecordatorioEnviado(true);
            citaRepository.save(cita);
            log.info("Recordatorio marcado como enviado para cita {}", citaId);
        });
    }

    @Transactional
    public void marcarConfirmacionEnviada(Long citaId) {
        citaRepository.findById(citaId).ifPresent(cita -> {
            cita.setConfirmacionEnviada(true);
            citaRepository.save(cita);
            log.info("Confirmación marcada como enviada para cita {}", citaId);
        });
    }

    public List<Cita> obtenerCitasDelMes(int anio, int mes) {
        return citaRepository.findCitasByMes(anio, mes);
    }

    // ── Estadísticas ──────────────────────────────────────────────────────────

    public List<ClienteEstadisticaDTO> obtenerTop10ClientesUltimoAnio() {
        LocalDate fechaHaceUnAnio = hoy().minusYears(1);
        List<Object[]> resultados = citaRepository.findTop10ClientesRaw(fechaHaceUnAnio);

        List<ClienteEstadisticaDTO> clientes = resultados.stream()
                .map(row -> new ClienteEstadisticaDTO(
                        (String) row[0], (String) row[1], (String) row[2],
                        ((Number) row[3]).longValue(), ((Number) row[4]).doubleValue()))
                .collect(Collectors.toList());

        clientes.forEach(cliente -> {
            String servicioMasFrecuente = citaRepository
                    .findServicioMasFrecuenteByTelefono(cliente.getTelefono(), fechaHaceUnAnio);
            cliente.setServicioMasFrecuente(
                    servicioMasFrecuente != null ? formatearNombreServicio(servicioMasFrecuente) : "Variado");
        });
        return clientes;
    }

    public Map<String, Object> obtenerEstadisticasGenerales() {
        LocalDate fechaHaceUnAnio = hoy().minusYears(1);
        Map<String, Object> estadisticas = new HashMap<>();

        Long clientesUnicos = citaRepository.countClientesUnicos(fechaHaceUnAnio);
        estadisticas.put("clientesUnicos", clientesUnicos);

        Long reservasCompletadas = citaRepository.countReservasCompletadas(fechaHaceUnAnio);
        estadisticas.put("reservasCompletadas", reservasCompletadas);

        String servicioMasPopular = citaRepository.findServicioMasPopular(fechaHaceUnAnio);
        estadisticas.put("servicioMasPopular",
                servicioMasPopular != null ? formatearNombreServicio(servicioMasPopular) : "N/A");

        if (clientesUnicos != null && clientesUnicos > 0) {
            estadisticas.put("promedioReservasPorCliente",
                    String.format("%.1f", (double) reservasCompletadas / clientesUnicos));
        } else {
            estadisticas.put("promedioReservasPorCliente", "0.0");
        }
        return estadisticas;
    }

    private String formatearNombreServicio(String tipoLavado) {
        if (tipoLavado == null) return "N/A";
        try {
            return TipoLavado.valueOf(tipoLavado).getDescripcion();
        } catch (IllegalArgumentException e) {
            return switch (tipoLavado) {
                case "LAVADO_COMPLETO_TURISMO"            -> "Lavado Completo Turismo";
                case "LAVADO_INTERIOR_TURISMO"            -> "Lavado Interior Turismo";
                case "LAVADO_EXTERIOR_TURISMO"            -> "Lavado Exterior Turismo";
                case "LAVADO_COMPLETO_RANCHERA"           -> "Lavado Completo Turismo Ranchera";
                case "LAVADO_INTERIOR_RANCHERA"           -> "Lavado Interior Turismo Ranchera";
                case "LAVADO_EXTERIOR_RANCHERA"           -> "Lavado Exterior Turismo Ranchera";
                case "LAVADO_COMPLETO_MONOVOLUMEN"        -> "Lavado Completo Monovolumen/Todoterreno Pequeño";
                case "LAVADO_INTERIOR_MONOVOLUMEN"        -> "Lavado Interior Monovolumen/Todoterreno Pequeño";
                case "LAVADO_EXTERIOR_MONOVOLUMEN"        -> "Lavado Exterior Monovolumen/Todoterreno Pequeño";
                case "LAVADO_COMPLETO_TODOTERRENO"        -> "Lavado Completo Todoterreno Grande";
                case "LAVADO_INTERIOR_TODOTERRENO"        -> "Lavado Interior Todoterreno Grande";
                case "LAVADO_EXTERIOR_TODOTERRENO"        -> "Lavado Exterior Todoterreno Grande";
                case "LAVADO_COMPLETO_FURGONETA_PEQUEÑA"  -> "Lavado Completo Furgoneta Pequeña";
                case "LAVADO_INTERIOR_FURGONETA_PEQUEÑA"  -> "Lavado Interior Furgoneta Pequeña";
                case "LAVADO_EXTERIOR_FURGONETA_PEQUEÑA"  -> "Lavado Exterior Furgoneta Pequeña";
                case "LAVADO_COMPLETO_FURGONETA_GRANDE"   -> "Lavado Completo Furgoneta Grande";
                case "LAVADO_INTERIOR_FURGONETA_GRANDE"   -> "Lavado Interior Furgoneta Grande";
                case "LAVADO_EXTERIOR_FURGONETA_GRANDE"   -> "Lavado Exterior Furgoneta Grande";
                case "TRATAMIENTO_OZONO"                  -> "Tratamiento de Ozono";
                case "ENCERADO"                           -> "Encerado de Vehículo a Mano";
                case "TAPICERIA_SIN_DESMONTAR"            -> "Limpieza de tapicería sin desmontar asientos";
                case "TAPICERIA_DESMONTANDO"              -> "Limpieza de tapicería desmontando asientos";
                default -> tipoLavado.replace("_", " ");
            };
        }
    }

    // ── Validaciones privadas ─────────────────────────────────────────────────

    /**
     * Normaliza la duración estimada según el tipo de lavado.
     * Tapicería siempre requiere 120 minutos (2 horas) independientemente de lo que
     * envíe el cliente, garantizando que HorarioService bloquee los 2 slots.
     */
    private void normalizarDuracion(Cita cita) {
        if (cita.getTipoLavado() == TipoLavado.TAPICERIA_SIN_DESMONTAR
                || cita.getTipoLavado() == TipoLavado.TAPICERIA_DESMONTANDO) {
            cita.setDuracionEstimada(120);
        }
    }

    private void validarDisponibilidadHorario(Cita cita) {
        LocalDate fecha  = cita.getFecha();
        LocalTime hora   = cita.getHora();
        TipoLavado tipo  = cita.getTipoLavado();
        Integer duracion = cita.getDuracionEstimada();

        // Tapicería — validación especial: máximo 1 cita POR HORA
        // (con duración de 120 min = 2 horas, bloquea 08:00-09:00)
        if (tipo == TipoLavado.TAPICERIA_SIN_DESMONTAR || tipo == TipoLavado.TAPICERIA_DESMONTANDO) {
            DayOfWeek dia = fecha.getDayOfWeek();
            if (dia == DayOfWeek.FRIDAY || dia == DayOfWeek.SATURDAY || dia == DayOfWeek.SUNDAY)
                throw new RuntimeException("Las citas de Limpieza de Tapicería solo están disponibles de Lunes a Jueves.");
            if (!hora.equals(LocalTime.of(8, 0)))
                throw new RuntimeException("Las citas de Limpieza de Tapicería solo se pueden reservar a las 08:00 (duración de 2 horas).");
            
            // Ocupa las 08:00 y las 09:00: las dos tienen que estar libres de cualquier cita, no solo de tapicería
            if (!horarioService.esHorarioDisponibleParaDuracion(fecha, LocalTime.of(8, 0), 120)) {
                throw new RuntimeException("No hay disponibilidad para Limpieza de Tapicería. El bloque de 08:00-10:00 ya está ocupado.");
            }
            return; // validación completa para tapicería
        }

        // Lavados normales — validar disponibilidad según citasHoraMañana configurado
        if (!horarioService.esHorarioDisponible(fecha, hora))
            throw new RuntimeException("El horario seleccionado no está disponible. Por favor, elija otro horario.");

        // Cita de 2 horas — validar que el slot siguiente también esté libre
        if (duracion != null && duracion >= 120) {
            if (!horarioService.esHorarioDisponibleParaDuracion(fecha, hora, duracion))
                throw new RuntimeException(
                        "No hay disponibilidad para 2 horas consecutivas. El horario de las " +
                        hora.plusHours(1) + " está ocupado.");
        }
    }

    /**
     * Impide reservar en fechas pasadas o, si es hoy, en una hora que ya ha pasado.
     */
    private void validarFechaHoraFutura(LocalDate fecha, LocalTime hora) {
        if (fecha == null || hora == null)
            throw new RuntimeException("La fecha y la hora de la cita son obligatorias");

        if (fecha.isBefore(hoy()))
            throw new RuntimeException("No se pueden crear citas en fechas pasadas");

        LocalDateTime inicioCita = LocalDateTime.of(fecha, hora);
        if (!inicioCita.isAfter(LocalDateTime.now(ZONA_ESPANA)))
            throw new RuntimeException("No se pueden crear citas en una hora que ya ha pasado");
    }

    /**
     * Actualiza una cita existente
     */
    public Cita actualizarCita(Cita cita) {
        if (cita.getId() == null) {
            throw new RuntimeException("ID de cita es requerido para actualizar");
        }
        
        // Verificar que la cita existe
        Cita citaExistente = citaRepository.findById(cita.getId())
            .orElseThrow(() -> new RuntimeException("Cita no encontrada con ID: " + cita.getId()));
        
        // Actualizar solo los campos permitidos
        if (cita.getNombre() != null) {
            citaExistente.setNombre(cita.getNombre());
        }
        if (cita.getTelefono() != null) {
            citaExistente.setTelefono(cita.getTelefono());
        }
        if (cita.getEmail() != null) {
            citaExistente.setEmail(cita.getEmail());
        }
        if (cita.getModeloVehiculo() != null) {
            citaExistente.setModeloVehiculo(cita.getModeloVehiculo());
        }
        if (cita.getFecha() != null) {
            citaExistente.setFecha(cita.getFecha());
        }
        if (cita.getHora() != null) {
            citaExistente.setHora(cita.getHora());
        }
        if (cita.getTipoLavado() != null) {
            citaExistente.setTipoLavado(cita.getTipoLavado());
        }
        if (cita.getObservaciones() != null) {
            citaExistente.setObservaciones(cita.getObservaciones());
        }
        
        return citaRepository.save(citaExistente);
    }
}