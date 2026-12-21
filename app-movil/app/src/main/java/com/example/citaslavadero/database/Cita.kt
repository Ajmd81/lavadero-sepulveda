package com.example.citaslavadero.database

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

/**
 * Cita reservada desde este móvil.
 * Solo se guardan aquí las citas que el servidor ha aceptado.
 */
@Entity(
    tableName = "citas",
    indices = [
        Index(value = ["fecha", "hora"], unique = true)
    ]
)
data class Cita(
    @PrimaryKey(autoGenerate = true)
    val id: Int = 0,
    /** Fecha en ISO 8601 (yyyy-MM-dd): ordena bien y es el formato que espera la API. */
    val fecha: String,
    /** Hora en formato HH:mm. */
    val hora: String,
    val nombreCliente: String,
    val email: String = "",
    val modeloCoche: String,
    val telefono: String,
    /** Código del tipo de lavado (nombre del enum en el servidor). */
    val tipoLavado: String,
    val estado: String = EstadosCita.PENDIENTE,
    /** Id de la cita en el servidor; sirve para el concepto del Bizum. */
    val remoteId: Long? = null,
    /** UUID público de la cita en el servidor: con él se consulta su estado real. */
    val publicId: String? = null,
    /** Cuándo se reservó (epoch ms): de aquí sale el plazo del Bizum. */
    val creadaEn: Long? = null,
    /** El lavadero ha registrado el Bizum (según el servidor). */
    @ColumnInfo(defaultValue = "0")
    val pagoRecibido: Boolean = false,
    /** Última vez que el estado se comprobó con el servidor (epoch ms); null = nunca. */
    val comprobadaEn: Long? = null
)

/** Estados de una cita tal como los guarda la app (los del servidor más uno propio). */
object EstadosCita {
    /** Recibida por el lavadero; falta el Bizum del 50 %. */
    const val PENDIENTE = "PENDIENTE"
    const val CONFIRMADA = "CONFIRMADA"
    const val EN_PROCESO = "EN_PROCESO"
    const val COMPLETADA = "COMPLETADA"
    const val NO_PRESENTADO = "NO_PRESENTADO"
    const val CANCELADA = "CANCELADA"
    /**
     * Solo existe en este móvil: el cliente ha anotado que ya hizo el Bizum
     * y el lavadero aún no lo ha registrado.
     */
    const val PAGO_ENVIADO = "PAGO_ENVIADO"
}
