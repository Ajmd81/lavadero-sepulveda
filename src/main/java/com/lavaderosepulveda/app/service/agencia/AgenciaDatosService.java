package com.lavaderosepulveda.app.service.agencia;

import com.lavaderosepulveda.app.model.cita.Cita;
import com.lavaderosepulveda.app.model.enums.CategoriaGasto;
import com.lavaderosepulveda.app.model.enums.EstadoCita;
import com.lavaderosepulveda.app.model.enums.EstadoFactura;
import com.lavaderosepulveda.app.model.enums.TipoLavado;
import com.lavaderosepulveda.app.model.facturacion.Factura;
import com.lavaderosepulveda.app.model.facturacion.FacturaRecibida;
import com.lavaderosepulveda.app.model.facturacion.Gasto;
import com.lavaderosepulveda.app.repository.cita.CitaRepository;
import com.lavaderosepulveda.app.repository.cita.DiaCerradoRepository;
import com.lavaderosepulveda.app.repository.facturacion.FacturaRecibidaRepository;
import com.lavaderosepulveda.app.repository.facturacion.FacturaRepository;
import com.lavaderosepulveda.app.repository.facturacion.GastoRepository;
import com.lavaderosepulveda.app.service.cita.HorarioService;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Prepara los datos reales que ve cada equipo de la agencia. SOLO LECTURA.
 *
 * Protección de datos: mismo criterio que el agente operativo y que la política de privacidad. La IA no recibe
 * nombres, teléfonos, emails, NIF, matrículas ni observaciones: conoce cada cosa por su referencia
 * ("reserva 12", "factura 2026/001", "compra 5") y {@link #referencias} le dice al dueño, en el panel, quién es.
 */
@Service
public class AgenciaDatosService {

    static final ZoneId ZONA = ZoneId.of("Europe/Madrid");
    private static final Locale ES = Locale.forLanguageTag("es-ES");
    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final int DIAS_AGENDA = 7;
    private static final int MAX_LINEAS = 40;

    private final CitaRepository citas;
    private final DiaCerradoRepository diasCerrados;
    private final HorarioService horarios;
    private final FacturaRepository facturas;
    private final FacturaRecibidaRepository recibidas;
    private final GastoRepository gastos;

    public AgenciaDatosService(CitaRepository citas, DiaCerradoRepository diasCerrados, HorarioService horarios,
                               FacturaRepository facturas, FacturaRecibidaRepository recibidas, GastoRepository gastos) {
        this.citas = citas;
        this.diasCerrados = diasCerrados;
        this.horarios = horarios;
        this.facturas = facturas;
        this.recibidas = recibidas;
        this.gastos = gastos;
    }

    /** Factura abreviada para el panel y para los agentes. */
    public record Pendiente(Long id, String numero, String nombre, LocalDate fecha, LocalDate vence, BigDecimal total) {}

    /** Mismas cuentas que la página "Resumen financiero" del panel. */
    public record Trimestre(int anio, int trimestre, BigDecimal ingresosBase, BigDecimal ivaRepercutido,
                            BigDecimal facturasRecibidasBase, BigDecimal ivaSoportado, BigDecimal otrosGastos,
                            BigDecimal liquidacionIva, int numEmitidas, int numRecibidas, int numGastos,
                            Map<String, BigDecimal> gastosPorCategoria) {}

    public Trimestre trimestre(int anio, int trimestre) {
        if (trimestre < 1 || trimestre > 4 || anio < 2000 || anio > 2100) {
            throw new IllegalArgumentException("Trimestre no válido");
        }
        LocalDate desde = LocalDate.of(anio, (trimestre - 1) * 3 + 1, 1);
        LocalDate hasta = desde.plusMonths(3).minusDays(1);

        List<Factura> emi = facturas.findByFechaBetweenOrderByFechaDesc(desde, hasta);
        List<FacturaRecibida> rec = recibidas.findByFechaFacturaBetween(desde, hasta);
        List<Gasto> gas = gastos.findByFechaBetween(desde, hasta);

        BigDecimal ingresosBase = suma(emi, Factura::getBaseImponible);
        BigDecimal repercutido = suma(emi, Factura::getTotal).subtract(ingresosBase);
        BigDecimal recibidasBase = suma(rec, FacturaRecibida::getBaseImponible);
        BigDecimal soportado = suma(rec, FacturaRecibida::getTotal).subtract(recibidasBase);

        Map<String, BigDecimal> categorias = new HashMap<>();
        rec.forEach(f -> categorias.merge(nombre(f.getCategoria()), cero(f.getTotal()), BigDecimal::add));
        gas.forEach(g -> categorias.merge(nombre(g.getCategoria()), cero(g.getImporte()), BigDecimal::add));
        Map<String, BigDecimal> ordenadas = categorias.entrySet().stream()
                .sorted(Map.Entry.<String, BigDecimal>comparingByValue().reversed())
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue, (a, b) -> a, LinkedHashMap::new));

        return new Trimestre(anio, trimestre, ingresosBase, repercutido, recibidasBase, soportado,
                suma(gas, Gasto::getImporte), repercutido.subtract(soportado),
                emi.size(), rec.size(), gas.size(), ordenadas);
    }

    public List<Pendiente> pendientesDeCobro() {
        return facturas.findByEstadoOrderByFechaDesc(EstadoFactura.PENDIENTE).stream()
                .sorted(Comparator.comparing(Factura::getFecha, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(f -> new Pendiente(f.getId(), f.getNumero(), f.getClienteNombre(), f.getFecha(), null, cero(f.getTotal())))
                .toList();
    }

    public List<Pendiente> pendientesDePago() {
        return recibidas.findPendientes().stream()
                .map(f -> new Pendiente(f.getId(), f.getNumeroFactura(), f.getProveedorNombre(), f.getFechaFactura(),
                        f.getFechaVencimiento(), cero(f.getTotal())))
                .toList();
    }

    /** Texto con los datos del negocio para un equipo. */
    public String para(String sector) {
        LocalDate hoy = LocalDate.now(ZONA);
        StringBuilder sb = new StringBuilder(servicios());
        switch (sector) {
            case "facturas" -> sb.append(cuentas(hoy));
            case "correo" -> sb.append(huecos(hoy)).append(agenda(hoy));
            case "marketing" -> sb.append(ocupacion(hoy)).append(fidelidad(hoy));
            case "publicidad", "redes" -> sb.append(ocupacion(hoy)).append(huecos(hoy));
            default -> throw new IllegalArgumentException("Equipo no válido");
        }
        return sb.toString();
    }

    /** A quién corresponde cada referencia que aparece en un trabajo. */
    public record Referencia(String referencia, String quien) {}

    private static final Pattern MENCION = Pattern.compile(
            "\\b(reserva|factura|compra)\\s+(?:n[º°.]{1,2}\\s*|n[úu]mero\\s+|#\\s*)?([\\p{Alnum}][\\p{Alnum}/_-]{0,39})",
            Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    /** Solo para enseñarlo en el panel: el resultado NUNCA debe volver a la IA. */
    public List<Referencia> referencias(String texto) {
        Map<String, Referencia> r = new LinkedHashMap<>();
        MENCION.matcher(texto).results().forEach(m -> {
            String tipo = m.group(1).toLowerCase(ES), numero = m.group(2), clave = tipo + " " + numero;
            if (r.containsKey(clave)) return;
            Optional<Stream<String>> quien = switch (tipo) {
                case "reserva" -> id(numero).flatMap(citas::findById).map(c -> Stream.of(c.getNombre(), c.getTelefono()));
                case "compra" -> id(numero).flatMap(recibidas::findById)
                        .map(f -> Stream.of(f.getProveedorNombre(), f.getNumeroFactura() == null ? null : "n.º " + f.getNumeroFactura()));
                default -> facturas.findByNumero(numero).map(f -> Stream.of(f.getClienteNombre()));
            };
            quien.map(s -> s.filter(v -> v != null && !v.isBlank()).collect(Collectors.joining(", ")))
                    .filter(s -> !s.isEmpty()).ifPresent(s -> r.put(clave, new Referencia(clave, s)));
        });
        return List.copyOf(r.values());
    }

    private static Optional<Long> id(String numero) {
        return numero.matches("\\d{1,18}") ? Optional.of(Long.valueOf(numero)) : Optional.empty();
    }

    // ── Bloques ──────────────────────────────────────────────────────────────

    private String servicios() {
        return Arrays.stream(TipoLavado.values())
                .map(t -> "- " + t.getDescripcion() + ": " + euros(BigDecimal.valueOf(t.getPrecio())) + ", " + t.getDuracion() + " min")
                .collect(Collectors.joining("\n", "SERVICIOS Y PRECIOS (IVA incluido; pueden subir de 3 a 5 € por exceso de suciedad o pelos de animal)\n", "\n"));
    }

    private String cuentas(LocalDate hoy) {
        int t = (hoy.getMonthValue() - 1) / 3 + 1;
        LocalDate antes = hoy.minusMonths(3);
        StringBuilder sb = new StringBuilder("\nCUENTAS YA CALCULADAS POR EL PROGRAMA (no las recalcules)\n");
        sb.append(linea(trimestre(hoy.getYear(), t), "Trimestre actual, sin terminar"));
        sb.append(linea(trimestre(antes.getYear(), (antes.getMonthValue() - 1) / 3 + 1), "Trimestre anterior"));

        sb.append(lista("FACTURAS EMITIDAS SIN COBRAR", pendientesDeCobro(), p -> "factura " + unaLinea(p.numero()), hoy));
        sb.append(lista("FACTURAS DE PROVEEDORES SIN PAGAR", pendientesDePago(), p -> "compra " + p.id(), hoy));
        sb.append("\nCitas completadas sin facturar: ").append(citas.findCitasCompletadasSinFacturar().size()).append("\n");
        return sb.toString();
    }

    private String linea(Trimestre t, String titulo) {
        String s = titulo + " (" + t.trimestre() + "T " + t.anio() + "): ingresos sin IVA " + euros(t.ingresosBase())
                + " en " + t.numEmitidas() + " facturas; IVA cobrado " + euros(t.ivaRepercutido())
                + "; compras con factura sin IVA " + euros(t.facturasRecibidasBase()) + " en " + t.numRecibidas()
                + " facturas; IVA soportado " + euros(t.ivaSoportado())
                + "; otros gastos " + euros(t.otrosGastos()) + " en " + t.numGastos() + " apuntes; diferencia de IVA "
                + euros(t.liquidacionIva()) + ".\n";
        if (!t.gastosPorCategoria().isEmpty()) {
            s += "  Gastos por categoría: " + t.gastosPorCategoria().entrySet().stream()
                    .map(e -> e.getKey() + " " + euros(e.getValue())).collect(Collectors.joining(", ")) + "\n";
        }
        return s;
    }

    private String lista(String titulo, List<Pendiente> l, Function<Pendiente, String> referencia, LocalDate hoy) {
        StringBuilder sb = new StringBuilder("\n" + titulo + ": " + l.size() + ", "
                + euros(suma(l, Pendiente::total)) + " en total\n");
        l.stream().limit(MAX_LINEAS).forEach(p -> {
            sb.append("- ").append(referencia.apply(p))
                    .append(" | ").append(p.fecha() == null ? "sin fecha" : p.fecha().format(DIA))
                    .append(" | ").append(euros(p.total()));
            if (p.vence() != null) {
                sb.append(p.vence().isBefore(hoy) ? " | VENCIDA el " : " | vence el ").append(p.vence().format(DIA));
            }
            sb.append("\n");
        });
        if (l.size() > MAX_LINEAS) sb.append("- … y ").append(l.size() - MAX_LINEAS).append(" más\n");
        return sb.toString();
    }

    private String huecos(LocalDate hoy) {
        LocalDateTime ahora = LocalDateTime.now(ZONA);
        StringBuilder sb = new StringBuilder("\nHUECOS LIBRES PARA CITA EN LOS PRÓXIMOS " + DIAS_AGENDA + " DÍAS\n");
        boolean hayAlguno = false;
        for (int i = 0; i < DIAS_AGENDA; i++) {
            LocalDate d = hoy.plusDays(i);
            // Mismos criterios que la web de reservas: días cerrados fuera y sin la hora de las 15
            String libres = diasCerrados.existsByFecha(d) ? "" : horarios.obtenerHorariosDisponibles(d).stream()
                    .filter(h -> h.getHour() != 15 && d.atTime(h).isAfter(ahora))
                    .map(h -> h.toString()).collect(Collectors.joining(", "));
            hayAlguno |= !libres.isEmpty();
            sb.append("- ").append(diaSemana(d.getDayOfWeek())).append(" ").append(d.format(DIA)).append(": ")
                    .append(libres.isEmpty() ? "cerrado o completo" : libres).append("\n");
        }
        // Puede ser una semana llena, vacaciones o un horario sin configurar: que no lo afirme ante un cliente
        if (!hayAlguno) sb.append("Ningún hueco en toda la semana: no lo des por seguro, pide que lo confirmen en la agenda.\n");
        return sb.toString();
    }

    private String agenda(LocalDate hoy) {
        List<Cita> l = citas.findCitasBetweenDates(hoy, hoy.plusDays(DIAS_AGENDA - 1L)).stream()
                .filter(c -> c.getEstado() != EstadoCita.CANCELADA).toList();
        StringBuilder sb = new StringBuilder("\nCITAS DE LOS PRÓXIMOS " + DIAS_AGENDA + " DÍAS: " + l.size() + "\n");
        l.stream().limit(MAX_LINEAS * 2L).forEach(c -> sb.append("- ").append(c.getFecha().format(DIA)).append(" ").append(c.getHora())
                .append(" | reserva ").append(c.getId())
                .append(" | ").append(c.getTipoLavado() == null ? "sin servicio" : c.getTipoLavado().getDescripcion())
                .append(" | ").append(c.getEstado() == null ? "" : c.getEstado().getDescripcion()).append("\n"));
        return sb.toString();
    }

    private String ocupacion(LocalDate hoy) {
        List<Cita> l = realizadas(hoy.minusWeeks(8), hoy.minusDays(1));
        Map<DayOfWeek, Long> dias = l.stream().collect(Collectors.groupingBy(c -> c.getFecha().getDayOfWeek(), Collectors.counting()));
        StringBuilder sb = new StringBuilder("\nCITAS DE LAS ÚLTIMAS 8 SEMANAS: " + l.size() + "\nPor día de la semana: ");
        sb.append(Arrays.stream(DayOfWeek.values()).map(d -> diaSemana(d) + " " + dias.getOrDefault(d, 0L))
                .collect(Collectors.joining(", "))).append("\nPor servicio: ");
        sb.append(l.stream().filter(c -> c.getTipoLavado() != null)
                .collect(Collectors.groupingBy(c -> c.getTipoLavado().getDescripcion(), Collectors.counting())).entrySet().stream()
                .sorted(Map.Entry.<String, Long>comparingByValue().reversed())
                .map(e -> e.getKey() + " " + e.getValue()).collect(Collectors.joining(", ", "", "\n")));
        long antes = realizadas(hoy.minusWeeks(16), hoy.minusWeeks(8).minusDays(1)).size();
        return sb.append("En las 8 semanas anteriores a esas hubo ").append(antes).append(".\n").toString();
    }

    /** Solo recuentos: para diseñar una campaña no hace falta saber quién es cada cliente. */
    private String fidelidad(LocalDate hoy) {
        Map<String, List<Cita>> porCliente = realizadas(hoy.minusYears(1), hoy).stream()
                .filter(c -> c.getTelefono() != null && !c.getTelefono().isBlank())
                .collect(Collectors.groupingBy(Cita::getTelefono));
        int[] tramos = new int[4];
        int unaVez = 0;
        for (List<Cita> l : porCliente.values()) {
            LocalDate ultima = l.stream().map(Cita::getFecha).max(Comparator.naturalOrder()).orElse(hoy);
            long dias = ChronoUnit.DAYS.between(ultima, hoy);
            tramos[dias <= 30 ? 0 : dias <= 90 ? 1 : dias <= 180 ? 2 : 3]++;
            if (l.size() == 1) unaVez++;
        }
        return "\nCLIENTES CON CITA EN EL ÚLTIMO AÑO: " + porCliente.size()
                + "\nHan venido una sola vez: " + unaVez
                + "\nÚltima visita: hace menos de 1 mes " + tramos[0] + ", entre 1 y 3 meses " + tramos[1]
                + ", entre 3 y 6 meses " + tramos[2] + ", más de 6 meses " + tramos[3] + "\n";
    }

    // ── Ayudas ───────────────────────────────────────────────────────────────

    private List<Cita> realizadas(LocalDate desde, LocalDate hasta) {
        return citas.findCitasBetweenDates(desde, hasta).stream()
                .filter(c -> c.getEstado() != EstadoCita.CANCELADA && c.getEstado() != EstadoCita.NO_PRESENTADO).toList();
    }

    /** Textos escritos a mano: se dejan en una línea corta para que no cuelen instrucciones. */
    private static String unaLinea(String s) {
        if (s == null || s.isBlank()) return "sin dato";
        String limpio = s.replaceAll("[\\s|]+", " ").trim();
        return limpio.isEmpty() ? "sin dato" : limpio.length() > 60 ? limpio.substring(0, 60) : limpio;
    }

    private static <T> BigDecimal suma(List<T> l, Function<T, BigDecimal> f) {
        return l.stream().map(f).map(AgenciaDatosService::cero).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private static BigDecimal cero(BigDecimal v) { return v == null ? BigDecimal.ZERO : v; }

    private static String nombre(CategoriaGasto categoria) {
        return categoria == null ? "Sin categoría" : categoria.getDescripcion();
    }

    private static String diaSemana(DayOfWeek d) { return d.getDisplayName(TextStyle.FULL, ES); }

    private static String euros(BigDecimal v) {
        return v.setScale(2, RoundingMode.HALF_UP).toPlainString().replace('.', ',') + " €";
    }
}
