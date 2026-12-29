package com.lavaderosepulveda.app.model.agencia;

import jakarta.persistence.*;

/** Ficha del negocio que leen los agentes. Una sola fila. */
@Entity
@Table(name = "agencia_ficha")
public class AgenciaFicha {

    public static final long UNICA = 1L;

    @Id
    private Long id = UNICA;

    /** Objeto JSON {campo: texto}. */
    @Column(nullable = false, columnDefinition = "TEXT")
    private String datos = "{}";

    public Long getId()                { return id; }
    public String getDatos()           { return datos; }
    public void setDatos(String datos) { this.datos = datos; }
}
