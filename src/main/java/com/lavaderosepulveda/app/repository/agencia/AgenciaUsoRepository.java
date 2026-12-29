package com.lavaderosepulveda.app.repository.agencia;

import com.lavaderosepulveda.app.model.agencia.AgenciaUso;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;

public interface AgenciaUsoRepository extends JpaRepository<AgenciaUso, LocalDate> {
}
