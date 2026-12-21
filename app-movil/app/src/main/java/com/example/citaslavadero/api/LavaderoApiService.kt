package com.example.citaslavadero.api

import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

/**
 * Endpoints públicos de la API de Lavadero Sepúlveda que usa la app de clientes.
 * (Listar o borrar citas exige iniciar sesión en el servidor: la app no los usa;
 * el estado de una cita propia se consulta por su UUID público.)
 */
interface LavaderoApiService {

    /** Crea una cita. Fecha en yyyy-MM-dd y hora en HH:mm. */
    @POST("api/citas")
    suspend fun crearCita(@Body cita: CitaRemota): Response<CitaRemota>

    /** Estado real de una cita, por su UUID público (lo devuelve crearCita). */
    @GET("api/citas/publico/{publicId}")
    suspend fun obtenerEstadoCita(@Path("publicId") publicId: String): Response<EstadoCitaRemoto>

    /** Horas libres de un día (fecha en yyyy-MM-dd). */
    @GET("api/citas/horarios-disponibles")
    suspend fun obtenerHorariosDisponibles(
        @Query("fecha") fecha: String
    ): Response<List<String>>

    /** Catálogo de tipos de lavado con precio. */
    @GET("api/enums/tipos-lavado")
    suspend fun obtenerTiposLavado(): Response<List<TipoLavadoRemoto>>

    /** Días cerrados entre dos fechas (yyyy-MM-dd), devueltos en yyyy-MM-dd. */
    @GET("api/dias-cerrados/fechas-cerradas")
    suspend fun obtenerDiasCerrados(
        @Query("inicio") inicio: String,
        @Query("fin") fin: String
    ): Response<List<String>>
}
