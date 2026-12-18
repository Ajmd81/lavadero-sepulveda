package com.lavaderosepulveda.app.model.cliente;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/**
 * Email que ha pedido no recibir comunicaciones que no sean imprescindibles para su cita
 * (p. ej. el email de recuperación tras no presentarse). LSSI art. 21.2 y RGPD art. 21.
 * Los emails de confirmación, recordatorio de pago o anulación de una cita sí se siguen enviando.
 */
@Entity
@Table(name = "bajas_comunicaciones")
public class BajaComunicacion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Email en minúsculas y sin espacios. */
    @Column(nullable = false, unique = true, length = 254)
    private String email;

    @Column(name = "fecha_baja", nullable = false)
    private LocalDateTime fechaBaja;

    protected BajaComunicacion() {
    }

    public BajaComunicacion(String email, LocalDateTime fechaBaja) {
        this.email = email;
        this.fechaBaja = fechaBaja;
    }

    public Long getId() { return id; }
    public String getEmail() { return email; }
    public LocalDateTime getFechaBaja() { return fechaBaja; }
}
