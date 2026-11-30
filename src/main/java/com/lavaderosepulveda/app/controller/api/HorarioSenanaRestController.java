package com.lavaderosepulveda.app.controller.api;

import com.lavaderosepulveda.app.model.cita.HorarioDiaSemana;
import com.lavaderosepulveda.app.model.enums.DiaSemana;
import com.lavaderosepulveda.app.repository.cita.HorarioDiaSemanaRepository;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * API REST del horario semanal (tabla horario_dia_semana).
 *
 * GET  /api/horarios-semana              -> los 7 días (los que no existen en BD salen cerrados y sin id)
 * PUT  /api/horarios-semana/{diaSemana}  -> crea o actualiza el horario de ese día
 */
@RestController
@RequestMapping("/api/horarios-semana")
public class HorarioSemanaRestController {

    private final HorarioDiaSemanaRepository horarioRepository;

    public HorarioSemanaRestController(HorarioDiaSemanaRepository horarioRepository) {
        this.horarioRepository = horarioRepository;
    }

    /** Body que envía el CRM. Las horas pueden venir como "08:00" o "08:00:00"; null = franja cerrada. */
    public record HorarioDiaSemanaRequest(
            LocalTime aperturaMañana,
            LocalTime cierreMañana,
            LocalTime aperturaTarde,
            LocalTime cierreTarde,
            Integer citasHoraMañana,
            Boolean activo
    ) {}

    @GetMapping
    public List<HorarioDiaSemana> listar() {
        Map<DiaSemana, HorarioDiaSemana> existentes = horarioRepository.findAll().stream()
                .collect(Collectors.toMap(HorarioDiaSemana::getDiaSemana, Function.identity(), (a, b) -> a));

        List<HorarioDiaSemana> resultado = new ArrayList<>();
        for (DiaSemana dia : DiaSemana.values()) {
            HorarioDiaSemana horario = existentes.get(dia);
            if (horario == null) {
                // No se guarda: solo se muestra para poder editarlo desde el CRM
                horario = new HorarioDiaSemana(dia, null, null, null, null);
                horario.setActivo(false);
            }
            resultado.add(horario);
        }
        return resultado;
    }

    @PutMapping("/{diaSemana}")
    public ResponseEntity<?> actualizar(@PathVariable String diaSemana,
                                        @RequestBody HorarioDiaSemanaRequest request) {
        DiaSemana dia;
        try {
            dia = DiaSemana.valueOf(diaSemana.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return error("Día de la semana no válido: " + diaSemana);
        }

        // Validar primero sobre un objeto temporal para no tocar la entidad si hay errores
        HorarioDiaSemana propuesto = new HorarioDiaSemana(dia,
                request.aperturaMañana(), request.cierreMañana(),
                request.aperturaTarde(), request.cierreTarde());

        if (!propuesto.isHorarioValido()) {
            return error("Cada franja necesita apertura y cierre, y la apertura debe ser anterior al cierre");
        }
        if (!propuesto.isSeparacionValida()) {
            return error("El cierre de la mañana debe ser anterior a la apertura de la tarde");
        }
        if (request.citasHoraMañana() != null && request.citasHoraMañana() < 1) {
            return error("Mínimo 1 cita por hora");
        }

        HorarioDiaSemana horario = horarioRepository.findByDiaSemana(dia).orElseGet(() -> {
            HorarioDiaSemana nuevo = new HorarioDiaSemana();
            nuevo.setDiaSemana(dia);
            return nuevo;
        });

        horario.setAperturaMañana(request.aperturaMañana());
        horario.setCierreMañana(request.cierreMañana());
        horario.setAperturaTarde(request.aperturaTarde());
        horario.setCierreTarde(request.cierreTarde());
        horario.setCitasHoraMañana(request.citasHoraMañana());
        horario.setActivo(request.activo() == null ? Boolean.TRUE : request.activo());

        return ResponseEntity.ok(horarioRepository.save(horario));
    }

    private ResponseEntity<Map<String, Object>> error(String mensaje) {
        return ResponseEntity.badRequest().body(Map.of(
                "codigo", "DATOS_INVALIDOS",
                "mensaje", mensaje,
                "timestamp", System.currentTimeMillis()
        ));
    }
}