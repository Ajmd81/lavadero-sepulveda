package com.lavaderosepulveda.app.service.agencia;

import com.lavaderosepulveda.app.model.agencia.AgenciaUso;
import com.lavaderosepulveda.app.repository.agencia.AgenciaUsoRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.LocalDate;

/**
 * Tope diario de trabajos de los agentes, para que el gasto en la API no se dispare.
 * Se cuenta por agente (un encargo a todo el equipo son 4) y se guarda en la base de datos,
 * así que reiniciar el servidor no lo pone a cero.
 */
@Service
public class AgenciaUsoService {

    private final AgenciaUsoRepository repository;
    private final int tope;

    public AgenciaUsoService(AgenciaUsoRepository repository,
                             @Value("${app.agencia.tope-diario:80}") int tope) {
        this.repository = repository;
        this.tope = tope;
    }

    public int tope() { return tope; }

    public int usadasHoy() { return hoy().getLlamadas(); }

    /** Reserva un trabajo antes de llamar a la IA. Devuelve false si ya se ha llegado al tope. */
    public synchronized boolean reservar() {
        AgenciaUso uso = hoy();
        if (uso.getLlamadas() >= tope) return false;
        uso.contarLlamada();
        repository.save(uso);
        return true;
    }

    public synchronized void anotarTokens(long entrada, long salida) {
        AgenciaUso uso = hoy();
        uso.sumarTokens(entrada, salida);
        repository.save(uso);
    }

    private AgenciaUso hoy() {
        LocalDate hoy = LocalDate.now(AgenciaDatosService.ZONA);
        return repository.findById(hoy).orElseGet(() -> new AgenciaUso(hoy));
    }
}
