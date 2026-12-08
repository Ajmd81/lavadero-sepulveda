package com.lavaderosepulveda.app.dto.cita;

import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

/**
 * Cita reservada desde la web, con lo necesario para controlar
 * el pago anticipado del 50% por Bizum (plazo de 24 horas).
 */
public record CitaPagoWebDTO(
        Long id,
        String nombre,
        String telefono,
        String email,
        String modeloVehiculo,
        String tipoLavado,
        String servicio,
        double precio,
        double importeAdelanto,
        @JsonFormat(pattern = "yyyy-MM-dd") LocalDate fecha,
        @JsonFormat(pattern = "HH:mm") LocalTime hora,
        String estado,
        boolean pagado,
        String referenciaPago,
        @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm") LocalDateTime reservadaEl,
        @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm") LocalDateTime plazoPago,
        boolean plazoVencido
) {
}
