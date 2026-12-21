package com.example.citaslavadero.util

import java.text.NumberFormat
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Formatos de cara al cliente (español de España). */
object Formatos {
    val ES: Locale = Locale("es", "ES")

    private val fechaLarga = DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", ES)
    private val fechaCorta = DateTimeFormatter.ofPattern("EEE d MMM", ES)

    /** «lunes 22 de diciembre» */
    fun fechaLarga(fecha: LocalDate): String = fechaLarga.format(fecha)

    /** «Lunes 22 de diciembre» (para encabezados y campos) */
    fun fechaLargaMayuscula(fecha: LocalDate): String =
        fechaLarga(fecha).replaceFirstChar { it.titlecase(ES) }

    /** «lun 22 dic» */
    fun fechaCorta(fecha: LocalDate): String = fechaCorta.format(fecha).replace(".", "")

    /** «25 €» o «12,50 €» */
    fun precio(euros: Double): String {
        val nf = NumberFormat.getNumberInstance(ES).apply {
            minimumFractionDigits = if (euros % 1.0 == 0.0) 0 else 2
            maximumFractionDigits = 2
        }
        return "${nf.format(euros)} €"
    }

    /** Teléfono tal como lo valida el servidor: 9 cifras, sin espacios ni prefijo +34. */
    fun normalizarTelefono(texto: String): String {
        val digitos = texto.filter(Char::isDigit)
        return when {
            digitos.length == 11 && digitos.startsWith("34") -> digitos.substring(2)
            digitos.length == 13 && digitos.startsWith("0034") -> digitos.substring(4)
            else -> digitos
        }
    }

    fun parsearFecha(iso: String): LocalDate? = runCatching { LocalDate.parse(iso) }.getOrNull()

    private val horaFlexible = DateTimeFormatter.ofPattern("H:mm")

    /** «09:00» o «9:00». */
    fun parsearHora(hhmm: String): LocalTime? = runCatching { LocalTime.parse(hhmm.trim(), horaFlexible) }.getOrNull()

    /** Horas que da el lavadero para hacer el Bizum desde que se reserva. */
    const val HORAS_PLAZO_BIZUM = 24L

    /**
     * Hasta cuándo hay que hacer el Bizum: 24 horas desde la reserva,
     * pero nunca después de la hora de la cita. null si faltan datos.
     */
    fun plazoBizum(fechaIso: String, hora: String, creadaEn: Long?): LocalDateTime? {
        val cita = parsearFecha(fechaIso)?.let { f -> parsearHora(hora)?.let { f.atTime(it) } } ?: return null
        val reservada = creadaEn?.let { LocalDateTime.ofInstant(Instant.ofEpochMilli(it), ZoneId.systemDefault()) }
            ?: return null
        val limite = reservada.plusHours(HORAS_PLAZO_BIZUM)
        return if (cita.isBefore(limite)) cita else limite
    }

    /** true si la cita empieza antes de que pasen 24 horas desde ahora (el plazo es «antes de la cita»). */
    fun citaAntesDelPlazo(fecha: LocalDate, hora: String, ahora: LocalDateTime = LocalDateTime.now()): Boolean {
        val inicio = parsearHora(hora)?.let { fecha.atTime(it) } ?: return false
        return inicio.isBefore(ahora.plusHours(HORAS_PLAZO_BIZUM))
    }

    /** «hoy a las 10:30», «mañana a las 9:15», «el lunes 22 a las 9:15». */
    fun momento(cuando: LocalDateTime, hoy: LocalDate = LocalDate.now()): String {
        val hora = "%d:%02d".format(cuando.hour, cuando.minute)
        val dia = when (cuando.toLocalDate()) {
            hoy -> "hoy"
            hoy.plusDays(1) -> "mañana"
            else -> "el " + DateTimeFormatter.ofPattern("EEEE d", ES).format(cuando)
        }
        return "$dia a las $hora"
    }

    /**
     * Primer día en que aún se puede reservar: hoy, salvo que ya haya cerrado
     * (o sea domingo), en cuyo caso el siguiente día abierto.
     */
    fun primerDiaReservable(ahora: LocalDate = LocalDate.now(), hora: LocalTime = LocalTime.now()): LocalDate {
        var dia = ahora
        val cierreHoy = when (dia.dayOfWeek) {
            DayOfWeek.SATURDAY -> HorariosUtil.HORA_CIERRE_SABADO
            DayOfWeek.SUNDAY -> 0
            else -> HorariosUtil.HORA_CIERRE_MAÑANA
        }
        if (hora.hour >= cierreHoy) dia = dia.plusDays(1)
        while (dia.dayOfWeek == DayOfWeek.SUNDAY) dia = dia.plusDays(1)
        return dia
    }
}
