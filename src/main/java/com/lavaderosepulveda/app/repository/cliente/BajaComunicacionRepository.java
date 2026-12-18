package com.lavaderosepulveda.app.repository.cliente;

import com.lavaderosepulveda.app.model.cliente.BajaComunicacion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface BajaComunicacionRepository extends JpaRepository<BajaComunicacion, Long> {

    boolean existsByEmail(String email);
}
