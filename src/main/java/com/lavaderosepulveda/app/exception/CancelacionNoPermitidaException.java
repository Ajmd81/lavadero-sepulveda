package com.lavaderosepulveda.app.exception;

/**
 * El cliente no puede cancelar la cita desde la app: ya ha pasado el plazo, ya está atendida
 * o el lavadero la ha cancelado. Se responde con 409 y el mensaje, que la app enseña tal cual.
 */
public class CancelacionNoPermitidaException extends RuntimeException {

    public CancelacionNoPermitidaException(String mensaje) {
        super(mensaje);
    }
}
