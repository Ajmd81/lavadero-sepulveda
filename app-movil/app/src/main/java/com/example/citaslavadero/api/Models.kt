package com.example.citaslavadero.api

import com.google.gson.annotations.SerializedName

/**
 * Modelo de datos para citas que coincide con la estructura de Spring Boot
 */
data class CitaRemota(
    @SerializedName("id")
    val id: Long? = null,

    /** UUID público (solo en la respuesta): permite consultar el estado después. */
    @SerializedName("publicId")
    val publicId: String? = null,

    @SerializedName("fecha")
    val fecha: String,

    @SerializedName("hora")
    val hora: String,

    @SerializedName("nombre")
    val nombre: String,

    @SerializedName("email")
    val email: String = "",

    @SerializedName("telefono")
    val telefono: String,

    @SerializedName("modeloVehiculo")
    val modeloVehiculo: String,

    @SerializedName("tipoLavado")
    val tipoLavado: String,

    @SerializedName("estado")
    val estado: String = "PENDIENTE"
)

/** Respuesta de GET /api/citas/publico/{publicId}: estado y pago, sin datos personales. */
data class EstadoCitaRemoto(
    @SerializedName("estado")
    val estado: String?,

    @SerializedName("pagoAdelantado")
    val pagoAdelantado: Boolean?
)
