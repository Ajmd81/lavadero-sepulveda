package com.lavaderosepulveda.app.repository.agente;

import com.lavaderosepulveda.app.model.agente.AgenteAccion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface AgenteAccionRepository extends JpaRepository<AgenteAccion, Long> {

    boolean existsByTipoAndCitaIdAndSimulada(AgenteAccion.Tipo tipo, Long citaId, Boolean simulada);

    Optional<AgenteAccion> findFirstByTipoAndCitaIdAndSimuladaOrderByFechaHoraDesc(
            AgenteAccion.Tipo tipo, Long citaId, Boolean simulada);

    List<AgenteAccion> findByFechaHoraGreaterThanEqualOrderByFechaHoraAsc(LocalDateTime desde);

    List<AgenteAccion> findTop100ByOrderByFechaHoraDesc();
}
