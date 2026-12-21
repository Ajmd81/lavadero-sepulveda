package com.example.citaslavadero.database

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface CitaDao {
    /** Orden cronológico real: la fecha está en ISO (yyyy-MM-dd). */
    @Query("SELECT * FROM citas ORDER BY fecha ASC, hora ASC")
    fun obtenerTodasLasCitas(): Flow<List<Cita>>

    /** La última reserva hecha desde este móvil: sirve para rellenar el formulario. */
    @Query("SELECT * FROM citas ORDER BY id DESC LIMIT 1")
    suspend fun ultimaCita(): Cita?

    @Query("SELECT * FROM citas WHERE id = :id")
    suspend fun porId(id: Int): Cita?

    /** Citas que se pueden consultar en el servidor, desde una fecha (ISO) en adelante. */
    @Query("SELECT * FROM citas WHERE publicId IS NOT NULL AND fecha >= :desde")
    suspend fun consultables(desde: String): List<Cita>

    /** Devuelve el id local (el de una cita nueva lo genera Room). */
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertarCita(cita: Cita): Long

    @Delete
    suspend fun eliminarCita(cita: Cita)
}
