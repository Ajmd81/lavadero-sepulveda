package com.example.citaslavadero.api

import com.example.citaslavadero.database.Cita

/** Cita local → cuerpo de POST /api/citas. Una creación nunca lleva id. */
fun Cita.toCitaRemota(): CitaRemota {
    return CitaRemota(
        id = null,
        fecha = this.fecha,
        hora = this.hora,
        nombre = this.nombreCliente,
        email = this.email,
        telefono = this.telefono,
        modeloVehiculo = this.modeloCoche,
        tipoLavado = this.tipoLavado
    )
}
