package com.lavaderosepulveda.app.service.agente;

import com.lavaderosepulveda.app.repository.agente.AgenteAccionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;

/**
 * Aplica el plazo de conservación del registro de acciones del agente autónomo
 * que figura en la Política de Privacidad (como máximo 1 año).
 */
@Service
public class LimpiezaRegistrosAgenteService {

    private static final Logger log = LoggerFactory.getLogger(LimpiezaRegistrosAgenteService.class);
    private static final ZoneId ZONA = ZoneId.of("Europe/Madrid");
    static final int MESES_CONSERVACION = 12;

    private final AgenteAccionRepository repository;

    public LimpiezaRegistrosAgenteService(AgenteAccionRepository repository) {
        this.repository = repository;
    }

    /** Todos los días a las 03:30. */
    @Scheduled(cron = "0 30 3 * * *", zone = "Europe/Madrid")
    @Transactional
    public void borrarRegistrosAntiguos() {
        LocalDateTime limite = LocalDateTime.now(ZONA).minusMonths(MESES_CONSERVACION);
        int borrados = repository.borrarAnterioresA(limite);
        if (borrados > 0) {
            log.info("Limpieza RGPD: {} acciones del agente anteriores a {} borradas", borrados, limite.toLocalDate());
        }
    }
}
