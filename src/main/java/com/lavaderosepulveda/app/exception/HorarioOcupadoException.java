package com.lavaderosepulveda.app.exception;

/**
 * La hora de una cita ya está cogida por otra o el lavadero no abre a esa hora.
 * Se responde con 409 y el mensaje, que el panel enseña tal cual.
 */
public class HorarioOcupadoException extends RuntimeException {

    public HorarioOcupadoException(String mensaje) {
        super(mensaje);
    }
}
