package com.lavaderosepulveda.app.service.cita;

import com.lavaderosepulveda.app.model.cita.Cita;
import com.lavaderosepulveda.app.model.cita.HorarioDiaSemana;
import com.lavaderosepulveda.app.model.enums.DiaSemana;
import com.lavaderosepulveda.app.model.enums.EstadoCita;
import com.lavaderosepulveda.app.repository.cita.CitaRepository;
import com.lavaderosepulveda.app.repository.cita.DiaCerradoRepository;
import com.lavaderosepulveda.app.repository.cita.HorarioDiaSemanaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

/** Con una cita por hora, una cita ocupa su hueco salvo que esté cancelada. */
@ExtendWith(MockitoExtension.class)
class HorarioServiceTest {

    private static final LocalDate MARTES = LocalDate.of(2026, 12, 22);
    private static final LocalTime LAS_10 = LocalTime.of(10, 0);

    @Mock private HorarioDiaSemanaRepository horarioDiaSemanaRepository;
    @Mock private CitaRepository citaRepository;
    @Mock private DiaCerradoRepository diaCerradoRepository;
    @InjectMocks private HorarioService horarioService;

    @BeforeEach
    void horarioDelMartes() {
        HorarioDiaSemana martes = new HorarioDiaSemana();
        martes.setDiaSemana(DiaSemana.MARTES);
        martes.setActivo(true);
        martes.setAperturaMañana(LocalTime.of(8, 0));
        martes.setCierreMañana(LocalTime.of(14, 0));
        martes.setAperturaTarde(LocalTime.of(17, 0));
        martes.setCierreTarde(LocalTime.of(20, 0));
        martes.setCitasHoraMañana(1);
        when(horarioDiaSemanaRepository.findByDiaSemana(DiaSemana.MARTES)).thenReturn(Optional.of(martes));
    }

    private static Cita cita(LocalTime hora, int minutos, EstadoCita estado) {
        Cita cita = new Cita();
        cita.setFecha(MARTES);
        cita.setHora(hora);
        cita.setDuracionEstimada(minutos);
        cita.setEstado(estado);
        return cita;
    }

    @ParameterizedTest
    @EnumSource(value = EstadoCita.class, names = "CANCELADA", mode = EnumSource.Mode.EXCLUDE)
    void unaCitaSinCancelarOcupaSuHora(EstadoCita estado) {
        when(citaRepository.findByFecha(MARTES)).thenReturn(List.of(cita(LAS_10, 60, estado)));
        assertFalse(horarioService.esHorarioDisponible(MARTES, LAS_10));
    }

    @ParameterizedTest
    @EnumSource(LugarDelDia.class)
    void unaCitaCanceladaDejaLibreSuHora(LugarDelDia lugar) {
        when(citaRepository.findByFecha(MARTES)).thenReturn(List.of(cita(lugar.hora, 60, EstadoCita.CANCELADA)));
        assertTrue(horarioService.esHorarioDisponible(MARTES, lugar.hora));
    }

    /** Las 8:00, el resto de la mañana y la tarde se calculan por caminos distintos. */
    enum LugarDelDia {
        PRIMERA_HORA(8), MANANA(10), TARDE(17);

        final LocalTime hora;

        LugarDelDia(int hora) {
            this.hora = LocalTime.of(hora, 0);
        }
    }

    @Test
    void unaCitaCanceladaDeDosHorasLiberaLasDos() {
        when(citaRepository.findByFecha(MARTES))
                .thenReturn(List.of(cita(LocalTime.of(8, 0), 120, EstadoCita.CANCELADA)));
        assertTrue(horarioService.esHorarioDisponibleParaDuracion(MARTES, LocalTime.of(8, 0), 120));
    }

    @Test
    void siSeReservaDeNuevoLaHoraCanceladaVuelveAQuedarOcupada() {
        when(citaRepository.findByFecha(MARTES)).thenReturn(List.of(
                cita(LAS_10, 60, EstadoCita.CANCELADA), cita(LAS_10, 60, EstadoCita.PENDIENTE)));
        assertFalse(horarioService.esHorarioDisponible(MARTES, LAS_10));
    }

    @Test
    void lasCanceladasNoCuentanEnLaOcupacion() {
        when(citaRepository.findByFecha(MARTES)).thenReturn(List.of(
                cita(LAS_10, 60, EstadoCita.CANCELADA), cita(LocalTime.of(11, 0), 60, EstadoCita.CONFIRMADA)));
        assertEquals(1, horarioService.obtenerEstadisticasOcupacion(MARTES).get("slotsOcupados"));
    }
}
