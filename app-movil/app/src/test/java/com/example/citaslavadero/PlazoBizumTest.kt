package com.example.citaslavadero

import com.example.citaslavadero.util.Formatos
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId

class PlazoBizumTest {

    private fun ms(fechaHora: LocalDateTime) = fechaHora.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

    @Test
    fun `cita lejana - plazo de 24 horas desde la reserva`() {
        val reservada = LocalDateTime.of(2026, 12, 21, 18, 40)
        val plazo = Formatos.plazoBizum("2026-12-28", "10:00", ms(reservada))
        assertEquals(LocalDateTime.of(2026, 12, 22, 18, 40), plazo)
    }

    @Test
    fun `cita en menos de 24 horas - plazo es la hora de la cita`() {
        val reservada = LocalDateTime.of(2026, 12, 21, 9, 0)
        val plazo = Formatos.plazoBizum("2026-12-21", "11:30", ms(reservada))
        assertEquals(LocalDateTime.of(2026, 12, 21, 11, 30), plazo)
    }

    @Test
    fun `sin hora de reserva no hay plazo`() {
        assertNull(Formatos.plazoBizum("2026-12-28", "10:00", null))
    }

    @Test
    fun `antes de reservar - cita cercana pide pagar antes de la cita`() {
        val ahora = LocalDateTime.of(2026, 12, 21, 18, 0)
        assertTrue(Formatos.citaAntesDelPlazo(LocalDate.of(2026, 12, 22), "9:00", ahora))
        assertFalse(Formatos.citaAntesDelPlazo(LocalDate.of(2026, 12, 23), "9:00", ahora))
    }

    @Test
    fun `momento relativo en espanol`() {
        val hoy = LocalDate.of(2026, 12, 21) // lunes
        assertEquals("hoy a las 9:05", Formatos.momento(LocalDateTime.of(2026, 12, 21, 9, 5), hoy))
        assertEquals("mañana a las 13:00", Formatos.momento(LocalDateTime.of(2026, 12, 22, 13, 0), hoy))
        assertEquals("el jueves 24 a las 10:30", Formatos.momento(LocalDateTime.of(2026, 12, 24, 10, 30), hoy))
    }
}
