package com.lavaderosepulveda.app.service.agente;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.lavaderosepulveda.app.model.agente.AgenteAccion;
import com.lavaderosepulveda.app.model.cita.Cita;
import com.lavaderosepulveda.app.model.enums.EstadoCita;
import com.lavaderosepulveda.app.model.enums.TipoLavado;
import com.lavaderosepulveda.app.repository.agente.AgenteAccionRepository;
import com.lavaderosepulveda.app.repository.cita.CitaRepository;
import com.lavaderosepulveda.app.service.cita.CitaService;
import com.lavaderosepulveda.app.service.cliente.BajaComunicacionService;
import com.lavaderosepulveda.app.service.notification.EmailService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.thymeleaf.context.Context;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** La IA trabaja con números de reserva; el nombre y el teléfono solo los ve el dueño. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class AgenteOperativoPrivacidadTest {

    private static final String DUENO = "dueno@example.com";
    private static final String CONTACTO = "Cliente $1 Prueba, 600000000";

    @Mock private AnthropicClient client;
    @Mock private CitaService citaService;
    @Mock private EmailService emailService;
    @Mock private CitaRepository citaRepository;
    @Mock private AgenteAccionRepository accionRepository;
    @Mock private BajaComunicacionService bajas;

    private final ObjectMapper mapper = new ObjectMapper();
    private AgenteOperativoHerramientas herramientas;
    private AgenteOperativoService servicio;

    @BeforeEach
    void preparar() {
        Cita cita = new Cita();
        cita.setId(12L);
        cita.setNombre("Cliente $1 Prueba");   // el $ comprueba que el nombre se inserta literal
        cita.setTelefono("600000000");
        cita.setEmail("cliente@example.com");
        cita.setFecha(LocalDate.now().plusDays(3));
        cita.setHora(LocalTime.of(10, 0));
        cita.setTipoLavado(TipoLavado.LAVADO_COMPLETO_TURISMO);
        cita.setEstado(EstadoCita.PENDIENTE);
        cita.setOrigen("WEB");

        when(citaService.obtenerCitaPorId(12L)).thenReturn(Optional.of(cita));
        when(citaRepository.findByOrigenAndFechaGreaterThanEqualAndEstadoNotOrderByFechaAscHoraAsc(
                eq("WEB"), any(), any())).thenReturn(List.of(cita));
        when(citaRepository.findAllById(any())).thenReturn(List.of(cita));
        when(client.estaConfigurado()).thenReturn(true);

        herramientas = new AgenteOperativoHerramientas(mapper, citaService, emailService, accionRepository,
                bajas, "https://example.com", DUENO);
        servicio = new AgenteOperativoService(client, herramientas, citaRepository, accionRepository,
                emailService, bajas, mapper, true, "ACTUAR");
    }

    private void laIaResponde(String texto) {
        ObjectNode r = mapper.createObjectNode();
        r.put("stop_reason", "end_turn");
        r.putArray("content").addObject().put("type", "text").put("text", texto);
        when(client.crearMensaje(anyString(), anyString(), any(), any(), anyInt())).thenReturn(r);
    }

    private void comprobarQueLaIaNoRecibeContacto() {
        ArgumentCaptor<ArrayNode> enviado = ArgumentCaptor.forClass(ArrayNode.class);
        verify(client).crearMensaje(anyString(), anyString(), any(), enviado.capture(), anyInt());
        String texto = enviado.getValue().toString();
        assertTrue(texto.contains("numero_reserva"), "la IA debe seguir recibiendo la cita");
        assertFalse(texto.contains("Prueba"), texto);
        assertFalse(texto.contains("600000000"), texto);
        assertFalse(texto.contains("cliente@example.com"), texto);
    }

    @Test
    void laRevisionNoEnviaDatosDeContactoALaIa() {
        laIaResponde("Nada que hacer");
        assertEquals("Nada que hacer", servicio.revisar());
        comprobarQueLaIaNoRecibeContacto();
    }

    @Test
    void elInformeLlegaConNombresAunqueLaIaNoLosReciba() {
        laIaResponde("- La reserva 12 sigue sin pagar. Llama a la reserva 12.");
        String informe = servicio.enviarInforme();
        comprobarQueLaIaNoRecibeContacto();
        assertEquals("- La reserva 12 (" + CONTACTO + ") sigue sin pagar. Llama a la reserva 12.", informe);
    }

    @Test
    void siLaIaNoNombraLaCitaElInformeLaListaAlFinal() {
        laIaResponde("Hay 1 cita sin pagar.");
        assertTrue(servicio.enviarInforme().endsWith("CLIENTES\n- Reserva 12: " + CONTACTO));
    }

    @Test
    void elAvisoAlDuenoLlevaElNombrePeroElRegistroNo() {
        String r = herramientas.ejecutar("avisar_al_dueno", mapper.createObjectNode()
                .put("asunto", "Sin pagar").put("mensaje", "Reserva nº 12 sin pagar, y la reserva 99 también"), false);
        assertTrue(r.contains("\"ok\":true"), r);

        ArgumentCaptor<Context> email = ArgumentCaptor.forClass(Context.class);
        verify(emailService).enviarEmailPersonalizado(eq(DUENO), anyString(), anyString(), email.capture());
        assertEquals(List.of("Reserva nº 12 (" + CONTACTO + ") sin pagar, y la reserva 99 también"),
                email.getValue().getVariable("lineas"));

        ArgumentCaptor<AgenteAccion> registro = ArgumentCaptor.forClass(AgenteAccion.class);
        verify(accionRepository).save(registro.capture());
        assertFalse(registro.getValue().getDetalle().contains("Prueba"));
    }
}
