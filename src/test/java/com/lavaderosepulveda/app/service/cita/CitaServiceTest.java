package com.lavaderosepulveda.app.service.cita;

import com.lavaderosepulveda.app.exception.HorarioOcupadoException;
import com.lavaderosepulveda.app.model.cita.Cita;
import com.lavaderosepulveda.app.model.cita.HorarioDiaSemana;
import com.lavaderosepulveda.app.model.enums.DiaSemana;
import com.lavaderosepulveda.app.model.enums.EstadoCita;
import com.lavaderosepulveda.app.model.enums.TipoLavado;
import com.lavaderosepulveda.app.repository.cita.CitaRepository;
import com.lavaderosepulveda.app.repository.cita.DiaCerradoRepository;
import com.lavaderosepulveda.app.repository.cita.HorarioDiaSemanaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Con una cita por hora: la tapicería ocupa las 08:00 y las 09:00 frente a cualquier cita,
 * y una cita cancelada no se reactiva si otra ya ha cogido su hora.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class CitaServiceTest {

    /** Un martes de dentro de unas semanas: la tapicería solo se reserva de lunes a jueves. */
    private static final LocalDate MARTES = LocalDate.now(ZoneId.of("Europe/Madrid"))
            .with(TemporalAdjusters.next(DayOfWeek.TUESDAY)).plusWeeks(2);
    private static final LocalTime LAS_8 = LocalTime.of(8, 0);
    private static final LocalTime LAS_9 = LocalTime.of(9, 0);
    private static final LocalTime LAS_11 = LocalTime.of(11, 0);

    @Mock private HorarioDiaSemanaRepository horarioDiaSemanaRepository;
    @Mock private CitaRepository citaRepository;
    @Mock private DiaCerradoRepository diaCerradoRepository;

    private final List<Cita> citas = new ArrayList<>();
    private CitaService citaService;

    @BeforeEach
    void preparar() {
        HorarioDiaSemana martes = new HorarioDiaSemana();
        martes.setDiaSemana(DiaSemana.MARTES);
        martes.setActivo(true);
        martes.setAperturaMañana(LAS_8);
        martes.setCierreMañana(LocalTime.of(14, 0));
        martes.setAperturaTarde(LocalTime.of(17, 0));
        martes.setCierreTarde(LocalTime.of(20, 0));
        martes.setCitasHoraMañana(1);
        when(horarioDiaSemanaRepository.findByDiaSemana(any())).thenReturn(Optional.of(martes));
        when(citaRepository.findByFecha(any())).thenAnswer(inv -> citas.stream()
                .filter(c -> c.getFecha().equals(inv.getArgument(0))).toList());
        when(citaRepository.findById(anyLong())).thenAnswer(inv -> citas.stream()
                .filter(c -> c.getId().equals(inv.getArgument(0))).findFirst());
        when(citaRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        HorarioService horarioService = new HorarioService();
        ReflectionTestUtils.setField(horarioService, "horarioDiaSemanaRepository", horarioDiaSemanaRepository);
        ReflectionTestUtils.setField(horarioService, "citaRepository", citaRepository);
        ReflectionTestUtils.setField(horarioService, "diaCerradoRepository", diaCerradoRepository);

        citaService = new CitaService();
        ReflectionTestUtils.setField(citaService, "citaRepository", citaRepository);
        ReflectionTestUtils.setField(citaService, "horarioService", horarioService);
        ReflectionTestUtils.setField(citaService, "diasCerradoRepository", diaCerradoRepository);
    }

    private Cita guardada(LocalDate fecha, LocalTime hora, TipoLavado tipo, EstadoCita estado) {
        Cita cita = nueva(fecha, hora, tipo);
        cita.setId((long) citas.size() + 1);
        cita.setDuracionEstimada(tipo.getDuracion());
        cita.setEstado(estado);
        citas.add(cita);
        return cita;
    }

    private static Cita nueva(LocalDate fecha, LocalTime hora, TipoLavado tipo) {
        Cita cita = new Cita();
        cita.setNombre("Cliente");
        cita.setTelefono("600000000");
        cita.setFecha(fecha);
        cita.setHora(hora);
        cita.setTipoLavado(tipo);
        return cita;
    }

    // ─── Tapicería ───────────────────────────────────────────────────────

    @ParameterizedTest
    @ValueSource(ints = {8, 9})
    void laTapiceriaNoSeReservaSiHayUnLavadoALas8OALas9(int hora) {
        guardada(MARTES, LocalTime.of(hora, 0), TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.PENDIENTE);

        RuntimeException error = assertThrows(RuntimeException.class,
                () -> citaService.crearCita(nueva(MARTES, LAS_8, TipoLavado.TAPICERIA_SIN_DESMONTAR)));

        assertEquals("No hay disponibilidad para Limpieza de Tapicería. El bloque de 08:00-10:00 ya está ocupado.",
                error.getMessage());
        verify(citaRepository, never()).save(any());
    }

    @Test
    void laTapiceriaNoSeReservaSiYaHayOtraTapiceria() {
        guardada(MARTES, LAS_8, TipoLavado.TAPICERIA_DESMONTANDO, EstadoCita.CONFIRMADA);

        assertThrows(RuntimeException.class,
                () -> citaService.crearCita(nueva(MARTES, LAS_8, TipoLavado.TAPICERIA_SIN_DESMONTAR)));
        verify(citaRepository, never()).save(any());
    }

    @Test
    void laTapiceriaSeReservaConLas8YLas9LibresAunqueHayaCitasCanceladas() {
        guardada(MARTES, LAS_9, TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.CANCELADA);
        guardada(MARTES, LocalTime.of(10, 0), TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.PENDIENTE);

        Cita cita = citaService.crearCita(nueva(MARTES, LAS_8, TipoLavado.TAPICERIA_SIN_DESMONTAR));

        assertEquals(120, cita.getDuracionEstimada());
    }

    @Test
    void unLavadoNoSeReservaALas9SiHayTapiceriaALas8() {
        guardada(MARTES, LAS_8, TipoLavado.TAPICERIA_SIN_DESMONTAR, EstadoCita.PENDIENTE);

        assertThrows(RuntimeException.class,
                () -> citaService.crearCita(nueva(MARTES, LAS_9, TipoLavado.LAVADO_COMPLETO_TURISMO)));
    }

    // ─── Reactivar una cita cancelada ────────────────────────────────────

    @Test
    void noSeReactivaUnaCitaCanceladaSiOtraHaCogidoSuHora() {
        Cita cancelada = guardada(MARTES, LAS_11, TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.CANCELADA);
        guardada(MARTES, LAS_11, TipoLavado.LAVADO_EXTERIOR_TURISMO, EstadoCita.PENDIENTE);

        HorarioOcupadoException error = assertThrows(HorarioOcupadoException.class,
                () -> citaService.cambiarEstado(cancelada.getId(), EstadoCita.CONFIRMADA));

        assertEquals(EstadoCita.CANCELADA, cancelada.getEstado());
        assertEquals("No se puede reactivar la cita: el " + String.format("%02d/%02d/%d",
                MARTES.getDayOfMonth(), MARTES.getMonthValue(), MARTES.getYear()) + " a las 11:00 ya hay otra cita.",
                error.getMessage());
        verify(citaRepository, never()).save(any());
    }

    @Test
    void noSeReactivaUnaTapiceriaCanceladaSiLas9EstanCogidas() {
        Cita cancelada = guardada(MARTES, LAS_8, TipoLavado.TAPICERIA_SIN_DESMONTAR, EstadoCita.CANCELADA);
        guardada(MARTES, LAS_9, TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.PENDIENTE);

        assertThrows(HorarioOcupadoException.class,
                () -> citaService.cambiarEstado(cancelada.getId(), EstadoCita.PENDIENTE));
        assertEquals(EstadoCita.CANCELADA, cancelada.getEstado());
    }

    @Test
    void seReactivaUnaCitaCanceladaSiSuHoraSigueLibre() {
        Cita cancelada = guardada(MARTES, LAS_11, TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.CANCELADA);
        guardada(MARTES, LocalTime.of(12, 0), TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.PENDIENTE);

        assertEquals(EstadoCita.CONFIRMADA, citaService.cambiarEstado(cancelada.getId(), EstadoCita.CONFIRMADA).getEstado());
    }

    @Test
    void lasCitasDeDiasPasadosCambianDeEstadoSinComprobarLaHora() {
        LocalDate ayer = LocalDate.now(ZoneId.of("Europe/Madrid")).minusDays(1);
        Cita cancelada = guardada(ayer, LAS_11, TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.CANCELADA);
        guardada(ayer, LAS_11, TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.COMPLETADA);

        assertEquals(EstadoCita.NO_PRESENTADO,
                citaService.cambiarEstado(cancelada.getId(), EstadoCita.NO_PRESENTADO).getEstado());
    }

    @Test
    void unaCitaALaMismaHoraQueOtraPuedeCambiarDeEstadoSiNoEstabaCancelada() {
        Cita primera = guardada(MARTES, LAS_11, TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.PENDIENTE);
        guardada(MARTES, LAS_11, TipoLavado.LAVADO_COMPLETO_TURISMO, EstadoCita.PENDIENTE);

        assertEquals(EstadoCita.CONFIRMADA, citaService.cambiarEstado(primera.getId(), EstadoCita.CONFIRMADA).getEstado());
    }
}
