package com.lavaderosepulveda.app.model.agente;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/**
 * Registro de cada acción que decide el agente autónomo.
 * - Sirve de auditoría (qué hizo y por qué).
 * - Evita repetir acciones (p. ej. dos recordatorios de pago a la misma reserva).
 * - En modo OBSERVAR se guardan con simulada=true y NO se ejecutan.
 */
@Entity
@Table(name = "agente_acciones", indexes = {
        @Index(name = "idx_agente_acc_cita", columnList = "cita_id"),
        @Index(name = "idx_agente_acc_fecha", columnList = "fecha_hora")
})
public class AgenteAccion {

    public enum Tipo { RECORDATORIO_PAGO, ANULACION_IMPAGO, NO_PRESENTADO, RECUPERACION, INFORME, AVISO_DUENO }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "fecha_hora", nullable = false)
    private LocalDateTime fechaHora;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Tipo tipo;

    @Column(name = "cita_id")
    private Long citaId;

    @Column(columnDefinition = "TEXT")
    private String detalle;

    @Column(nullable = false)
    private Boolean simulada = false;

    public AgenteAccion() {}

    public AgenteAccion(LocalDateTime fechaHora, Tipo tipo, Long citaId, String detalle, boolean simulada) {
        this.fechaHora = fechaHora;
        this.tipo = tipo;
        this.citaId = citaId;
        this.detalle = detalle;
        this.simulada = simulada;
    }

    public Long getId()                { return id; }
    public LocalDateTime getFechaHora(){ return fechaHora; }
    public Tipo getTipo()              { return tipo; }
    public Long getCitaId()            { return citaId; }
    public String getDetalle()         { return detalle; }
    public Boolean getSimulada()       { return simulada; }
}
