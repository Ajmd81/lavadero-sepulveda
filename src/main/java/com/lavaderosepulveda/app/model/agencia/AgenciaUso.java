package com.lavaderosepulveda.app.model.agencia;

import jakarta.persistence.*;

import java.time.LocalDate;

/** Consumo diario de la agencia: sirve para aplicar el tope y ver el gasto. */
@Entity
@Table(name = "agencia_uso")
public class AgenciaUso {

    @Id
    private LocalDate fecha;

    @Column(nullable = false)
    private int llamadas;

    @Column(name = "tokens_entrada", nullable = false)
    private long tokensEntrada;

    @Column(name = "tokens_salida", nullable = false)
    private long tokensSalida;

    public AgenciaUso() {}

    public AgenciaUso(LocalDate fecha) { this.fecha = fecha; }

    public LocalDate getFecha()     { return fecha; }
    public int getLlamadas()        { return llamadas; }
    public long getTokensEntrada()  { return tokensEntrada; }
    public long getTokensSalida()   { return tokensSalida; }

    public void contarLlamada() { llamadas++; }

    public void sumarTokens(long entrada, long salida) {
        tokensEntrada += entrada;
        tokensSalida += salida;
    }
}
