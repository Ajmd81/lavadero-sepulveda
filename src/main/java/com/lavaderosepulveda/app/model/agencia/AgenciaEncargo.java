package com.lavaderosepulveda.app.model.agencia;

import jakarta.persistence.*;

import java.time.LocalDateTime;

/** Trabajo preparado por los agentes de la agencia. Es siempre un borrador: nada se envía desde aquí. */
@Entity
@Table(name = "agencia_encargos", indexes = @Index(name = "idx_agencia_enc_creado", columnList = "creado"))
public class AgenciaEncargo {

    public enum Estado { revisar, aprobado }

    @Id
    @Column(length = 40)
    private String id;

    @Column(nullable = false, length = 20)
    private String sector;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String peticion;

    /** Lista JSON con lo que ha escrito cada agente: [{a, i, puesto, t}]. */
    @Column(nullable = false, columnDefinition = "TEXT")
    private String partes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Estado estado = Estado.revisar;

    @Column(nullable = false)
    private LocalDateTime creado;

    public String getId()                       { return id; }
    public void setId(String id)                { this.id = id; }
    public String getSector()                   { return sector; }
    public void setSector(String sector)        { this.sector = sector; }
    public String getPeticion()                 { return peticion; }
    public void setPeticion(String peticion)    { this.peticion = peticion; }
    public String getPartes()                   { return partes; }
    public void setPartes(String partes)        { this.partes = partes; }
    public Estado getEstado()                   { return estado; }
    public void setEstado(Estado estado)        { this.estado = estado; }
    public LocalDateTime getCreado()            { return creado; }
    public void setCreado(LocalDateTime creado) { this.creado = creado; }
}
