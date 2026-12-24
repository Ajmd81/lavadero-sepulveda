package com.lavaderosepulveda.app.model.cita;

import com.lavaderosepulveda.app.model.enums.EstadoCita;

import com.lavaderosepulveda.app.model.enums.TipoLavado;

import jakarta.persistence.*;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.UUID;

@Entity
@Table(name = "citas", indexes = {
        @Index(name = "idx_citas_fecha",      columnList = "fecha"),
        @Index(name = "idx_citas_estado",     columnList = "estado"),
        @Index(name = "idx_citas_telefono",   columnList = "telefono"),
        @Index(name = "idx_citas_cliente_id", columnList = "cliente_id"),
        @Index(name = "idx_citas_public_id",  columnList = "public_id") // ← índice para búsquedas por UUID
})
public class Cita {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /**
     * ID público expuesto en la API y URLs.
     * Evita que un atacante enumere citas incrementando el ID numérico.
     * Se genera automáticamente en @PrePersist — nunca se sobreescribe.
     */
    @Column(name = "public_id", unique = true, nullable = false, updatable = false, length = 36)
    private String publicId;

    @NotBlank(message = "El nombre es obligatorio")
    @Column(nullable = false)
    private String nombre;

    @Email(message = "Formato de email no válido")
    @Column
    private String email;

    @NotBlank(message = "El teléfono es obligatorio")
    @Column(nullable = false)
    private String telefono;

    @NotBlank(message = "El modelo del vehículo es obligatorio")
    @Column(name = "modelo_vehiculo", nullable = false)
    private String modeloVehiculo;

    @NotNull(message = "El tipo de lavado es obligatorio")
    @Enumerated(EnumType.STRING)
    @Column(name = "tipo_lavado", nullable = false)
    @Convert(converter = TipoLavadoConverter.class)
    private TipoLavado tipoLavado;

    @NotNull(message = "La fecha es obligatoria")
    @Column(nullable = false)
    private LocalDate fecha;

    @NotNull(message = "La hora es obligatoria")
    @Column(nullable = false)
    private LocalTime hora;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private EstadoCita estado = EstadoCita.PENDIENTE;

    @Column(name = "pago_adelantado", nullable = false)
    private Boolean pagoAdelantado = false;

    @Column(name = "referencia_pago")
    private String referenciaPago;

    @Column(columnDefinition = "TEXT")
    private String observaciones;

    // ── Campos CRM ────────────────────────────────────────────────────────────

    @Column(name = "cliente_id")
    private Long clienteId;

    @Column(name = "duracion_estimada")
    private Integer duracionEstimada;

    @Column(name = "hora_llegada")
    private LocalTime horaLlegada;

    @Column(name = "hora_inicio")
    private LocalTime horaInicio;

    @Column(name = "hora_fin")
    private LocalTime horaFin;

    @Column(name = "recordatorio_enviado")
    private Boolean recordatorioEnviado = false;

    @Column(name = "confirmacion_enviada")
    private Boolean confirmacionEnviada = false;

    @Column(name = "facturada")
    private Boolean facturada = false;

    @Column(name = "factura_id")
    private Long facturaId;

    private String matricula;

    /**
     * Desde dónde se reservó la cita: "WEB" (formulario público o API sin login)
     * o "PANEL" (creada por el admin). Las citas anteriores a este campo quedan a null.
     */
    @Column(name = "origen", length = 10)
    private String origen;

    /**
     * Fecha y hora en que el cliente aceptó la Política de Privacidad al reservar online.
     * Sirve como prueba de que se le informó (art. 7.1 RGPD). Lo fija siempre el servidor.
     */
    @Column(name = "privacidad_aceptada_en")
    private LocalDateTime privacidadAceptadaEn;

    // ── Cancelación por el cliente (desde la app) ─────────────────────────────

    /** Motivo elegido de la lista de la app («No puedo ir a esa hora»…). */
    @Column(name = "motivo_cancelacion", length = 60)
    private String motivoCancelacion;

    /** Comentario libre del cliente al cancelar. */
    @Column(name = "comentario_cancelacion", length = 500)
    private String comentarioCancelacion;

    /** true si la canceló el propio cliente; null en el resto. */
    @Column(name = "cancelada_por_cliente")
    private Boolean canceladaPorCliente;

    @Column(name = "cancelada_en")
    private LocalDateTime canceladaEn;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // ── Constructores ─────────────────────────────────────────────────────────

    public Cita() {
    }

    public Cita(String nombre, String email, String telefono, String modeloVehiculo,
                TipoLavado tipoLavado, LocalDate fecha, LocalTime hora) {
        this.nombre = nombre;
        this.email = email;
        this.telefono = telefono;
        this.modeloVehiculo = modeloVehiculo;
        this.tipoLavado = tipoLavado;
        this.fecha = fecha;
        this.hora = hora;
        this.estado = EstadoCita.PENDIENTE;
        this.pagoAdelantado = false;
    }

    // ── Callbacks JPA ─────────────────────────────────────────────────────────

    @PrePersist
    protected void onCreate() {
        // Generar UUID público si no existe (nunca se sobreescribe)
        if (publicId == null || publicId.isBlank()) {
            publicId = UUID.randomUUID().toString();
        }
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
        if (duracionEstimada == null) {
            duracionEstimada = 60;
        }
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    // ── Getters y Setters ─────────────────────────────────────────────────────

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getPublicId() { return publicId; }
    // Sin setter — publicId es inmutable tras la persistencia

    public String getNombre() { return nombre; }
    public void setNombre(String nombre) { this.nombre = nombre; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getTelefono() { return telefono; }
    public void setTelefono(String telefono) { this.telefono = telefono; }

    public String getModeloVehiculo() { return modeloVehiculo; }
    public void setModeloVehiculo(String modeloVehiculo) { this.modeloVehiculo = modeloVehiculo; }

    public TipoLavado getTipoLavado() { return tipoLavado; }
    public void setTipoLavado(TipoLavado tipoLavado) { this.tipoLavado = tipoLavado; }

    public LocalDate getFecha() { return fecha; }
    public void setFecha(LocalDate fecha) { this.fecha = fecha; }

    public LocalTime getHora() { return hora; }
    public void setHora(LocalTime hora) { this.hora = hora; }

    public EstadoCita getEstado() { return estado; }
    public void setEstado(EstadoCita estado) { this.estado = estado; }

    public Boolean isPagoAdelantado() { return pagoAdelantado; }
    public void setPagoAdelantado(Boolean pagoAdelantado) { this.pagoAdelantado = pagoAdelantado; }

    public String getReferenciaPago() { return referenciaPago; }
    public void setReferenciaPago(String referenciaPago) { this.referenciaPago = referenciaPago; }

    public String getObservaciones() { return observaciones; }
    public void setObservaciones(String observaciones) { this.observaciones = observaciones; }

    public Long getClienteId() { return clienteId; }
    public void setClienteId(Long clienteId) { this.clienteId = clienteId; }

    public Integer getDuracionEstimada() { return duracionEstimada; }
    public void setDuracionEstimada(Integer duracionEstimada) { this.duracionEstimada = duracionEstimada; }

    public LocalTime getHoraLlegada() { return horaLlegada; }
    public void setHoraLlegada(LocalTime horaLlegada) { this.horaLlegada = horaLlegada; }

    public LocalTime getHoraInicio() { return horaInicio; }
    public void setHoraInicio(LocalTime horaInicio) { this.horaInicio = horaInicio; }

    public LocalTime getHoraFin() { return horaFin; }
    public void setHoraFin(LocalTime horaFin) { this.horaFin = horaFin; }

    public Boolean getRecordatorioEnviado() { return recordatorioEnviado; }
    public void setRecordatorioEnviado(Boolean recordatorioEnviado) { this.recordatorioEnviado = recordatorioEnviado; }

    public Boolean getConfirmacionEnviada() { return confirmacionEnviada; }
    public void setConfirmacionEnviada(Boolean confirmacionEnviada) { this.confirmacionEnviada = confirmacionEnviada; }

    public Boolean getFacturada() { return facturada; }
    public void setFacturada(Boolean facturada) { this.facturada = facturada; }

    public Long getFacturaId() { return facturaId; }
    public void setFacturaId(Long facturaId) { this.facturaId = facturaId; }

    public String getMatricula() { return matricula; }
    public void setMatricula(String matricula) { this.matricula = matricula; }

    public String getOrigen() { return origen; }
    public void setOrigen(String origen) { this.origen = origen; }
    public LocalDateTime getPrivacidadAceptadaEn() { return privacidadAceptadaEn; }
    public void setPrivacidadAceptadaEn(LocalDateTime privacidadAceptadaEn) { this.privacidadAceptadaEn = privacidadAceptadaEn; }

    public String getMotivoCancelacion() { return motivoCancelacion; }
    public void setMotivoCancelacion(String motivoCancelacion) { this.motivoCancelacion = motivoCancelacion; }

    public String getComentarioCancelacion() { return comentarioCancelacion; }
    public void setComentarioCancelacion(String comentarioCancelacion) { this.comentarioCancelacion = comentarioCancelacion; }

    public Boolean getCanceladaPorCliente() { return canceladaPorCliente; }
    public void setCanceladaPorCliente(Boolean canceladaPorCliente) { this.canceladaPorCliente = canceladaPorCliente; }

    public LocalDateTime getCanceladaEn() { return canceladaEn; }
    public void setCanceladaEn(LocalDateTime canceladaEn) { this.canceladaEn = canceladaEn; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    @Override
    public String toString() {
        return "Cita{" +
                "id=" + id +
                ", publicId='" + publicId + '\'' +
                ", nombre='" + nombre + '\'' +
                ", email='" + email + '\'' +
                ", telefono='" + telefono + '\'' +
                ", modeloVehiculo='" + modeloVehiculo + '\'' +
                ", tipoLavado=" + tipoLavado +
                ", fecha=" + fecha +
                ", hora=" + hora +
                ", estado=" + estado +
                ", pagoAdelantado=" + pagoAdelantado +
                ", clienteId=" + clienteId +
                ", facturada=" + facturada +
                ", observaciones='" + observaciones + '\'' +
                '}';
    }
}