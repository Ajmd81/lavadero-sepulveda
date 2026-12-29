package com.lavaderosepulveda.app.repository.agencia;

import com.lavaderosepulveda.app.model.agencia.AgenciaEncargo;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AgenciaEncargoRepository extends JpaRepository<AgenciaEncargo, String> {
    List<AgenciaEncargo> findTop200ByOrderByCreadoDesc();
}
