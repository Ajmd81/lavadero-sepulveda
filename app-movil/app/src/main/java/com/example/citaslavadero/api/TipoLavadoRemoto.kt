package com.example.citaslavadero.api

import com.google.gson.annotations.SerializedName

/** Elemento de GET /api/enums/tipos-lavado (público). */
data class TipoLavadoRemoto(
    @SerializedName("valor")
    val valor: String,

    @SerializedName("descripcion")
    val descripcion: String,

    @SerializedName("precio")
    val precio: Double
)
