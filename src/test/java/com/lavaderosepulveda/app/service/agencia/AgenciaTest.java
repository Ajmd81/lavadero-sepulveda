package com.lavaderosepulveda.app.service.agencia;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lavaderosepulveda.app.model.auth.Usuario;
import com.lavaderosepulveda.app.model.cita.Cita;
import com.lavaderosepulveda.app.model.cita.HorarioDiaSemana;
import com.lavaderosepulveda.app.model.enums.CategoriaGasto;
import com.lavaderosepulveda.app.model.enums.DiaSemana;
import com.lavaderosepulveda.app.model.enums.EstadoCita;
import com.lavaderosepulveda.app.model.enums.TipoLavado;
import com.lavaderosepulveda.app.model.facturacion.Factura;
import com.lavaderosepulveda.app.model.facturacion.FacturaRecibida;
import com.lavaderosepulveda.app.repository.agencia.AgenciaEncargoRepository;
import com.lavaderosepulveda.app.repository.agencia.AgenciaUsoRepository;
import com.lavaderosepulveda.app.repository.auth.UsuarioRepository;
import com.lavaderosepulveda.app.repository.cita.CitaRepository;
import com.lavaderosepulveda.app.repository.cita.HorarioDiaSemanaRepository;
import com.lavaderosepulveda.app.repository.facturacion.FacturaRecibidaRepository;
import com.lavaderosepulveda.app.repository.facturacion.FacturaRepository;
import com.lavaderosepulveda.app.security.JwtService;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Arranca la aplicación con una base de datos en memoria y una API de Claude simulada: no gasta ni toca datos reales. */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:agencia;DB_CLOSE_DELAY=-1",
        "spring.datasource.username=sa", "spring.datasource.password=",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "jwt.secret=clave-solo-para-las-pruebas-con-longitud-suficiente-0123456789-abcdefghij",
        "app.bajas.secret=clave-solo-para-las-pruebas-0123456789",
        "app.agente.api-key=clave-de-prueba", "app.agente.autonomo.enabled=false",
        "app.recordatorios.enabled=false", "app.agencia.tope-diario=3"
})
@AutoConfigureMockMvc
class AgenciaTest {

    private static final List<String> PETICIONES = new CopyOnWriteArrayList<>();
    private static volatile int estadoIa = 200;
    private static final HttpServer IA = arrancarIa();

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired JwtService jwt;
    @Autowired UsuarioRepository usuarios;
    @Autowired CitaRepository citas;
    @Autowired FacturaRepository facturas;
    @Autowired FacturaRecibidaRepository recibidas;
    @Autowired AgenciaUsoRepository usos;
    @Autowired AgenciaEncargoRepository encargos;
    @Autowired AgenciaDatosService datos;
    @Autowired HorarioDiaSemanaRepository horarios;

    @DynamicPropertySource
    static void ia(DynamicPropertyRegistry r) {
        r.add("app.agente.base-url", () -> "http://127.0.0.1:" + IA.getAddress().getPort());
    }

    private static HttpServer arrancarIa() {
        try {
            HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            s.createContext("/v1/messages", x -> {
                PETICIONES.add(new String(x.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
                byte[] b = (estadoIa == 200
                        ? "{\"content\":[{\"type\":\"thinking\",\"thinking\":\"no\"},{\"type\":\"text\",\"text\":\"Borrador listo\"}],"
                          + "\"stop_reason\":\"end_turn\",\"usage\":{\"input_tokens\":100,\"cache_read_input_tokens\":20,\"output_tokens\":30}}"
                        : "{\"error\":{\"type\":\"overloaded_error\"}}").getBytes(StandardCharsets.UTF_8);
                x.getResponseHeaders().add("Content-Type", "application/json");
                x.sendResponseHeaders(estadoIa, b.length);
                x.getResponseBody().write(b);
                x.close();
            });
            s.start();
            return s;
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @AfterAll
    static void pararIa() { IA.stop(0); }

    @BeforeEach
    void limpio() {
        PETICIONES.clear();
        estadoIa = 200;
        usos.deleteAll();
        encargos.deleteAll();
        citas.deleteAll();
        facturas.deleteAll();
        recibidas.deleteAll();
    }

    private MockHttpServletRequestBuilder con(MockHttpServletRequestBuilder r) {
        Usuario u = usuarios.findAll().get(0);
        return r.header("Authorization", "Bearer " + jwt.generarToken(u.getUsername())).contentType(MediaType.APPLICATION_JSON);
    }

    private static String encargo(String sector) {
        return "{\"sector\":\"" + sector + "\",\"agente\":\"Leo\",\"puesto\":\"Redacta\",\"instrucciones\":\"Escribe.\","
                + "\"equipo\":false,\"peticion\":\"Responde a este correo\"}";
    }

    private Cita cita(String nombre, LocalDate fecha, int hora) {
        Cita c = new Cita();
        c.setNombre(nombre);
        c.setTelefono("600111222");
        c.setEmail("cliente@ejemplo.es");
        c.setMatricula("1234ABC");
        c.setObservaciones("alergia a perfumes");
        c.setModeloVehiculo("Seat León");
        c.setTipoLavado(TipoLavado.LAVADO_COMPLETO_TURISMO);
        c.setFecha(fecha);
        c.setHora(LocalTime.of(hora, 0));
        c.setEstado(EstadoCita.CONFIRMADA);
        return citas.save(c);
    }

    @Test
    void sinIniciarSesionNoSeEntra() throws Exception {
        for (MockHttpServletRequestBuilder r : List.of(get("/api/agencia/estado"), get("/api/agencia/encargos"),
                get("/api/agencia/ficha"), get("/api/agencia/cuentas?anio=2026&trimestre=4"),
                post("/api/agencia/trabajar").contentType(MediaType.APPLICATION_JSON).content(encargo("correo")))) {
            int s = mvc.perform(r).andReturn().getResponse().getStatus();
            assertThat(s).isIn(302, 401, 403);
        }
        assertThat(PETICIONES).isEmpty();
    }

    @Test
    void laIaRecibeLaAgendaSinDatosPersonales() throws Exception {
        Cita c = cita("Marta García López", LocalDate.now(AgenciaDatosService.ZONA).plusDays(1), 10);
        mvc.perform(con(post("/api/agencia/trabajar")).content(encargo("correo")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.texto").value("Borrador listo"));
        assertThat(PETICIONES).hasSize(1);
        assertThat(PETICIONES.get(0)).contains("reserva " + c.getId(), "Lavado Completo Turismo", "HUECOS LIBRES")
                .doesNotContain("Marta", "García", "600111222", "cliente@ejemplo.es", "1234ABC", "alergia", "Seat");
    }

    @Test
    void losHuecosDescuentanLasCitasYAvisanSiNoHayNinguno() {
        horarios.deleteAll();
        assertThat(datos.para("correo")).contains("no lo des por seguro");

        LocalDate d = LocalDate.now(AgenciaDatosService.ZONA).plusDays(1);
        HorarioDiaSemana h = new HorarioDiaSemana();
        h.setDiaSemana(DiaSemana.values()[d.getDayOfWeek().getValue() - 1]);
        h.setAperturaMañana(LocalTime.of(9, 0));
        h.setCierreMañana(LocalTime.of(12, 0));
        h.setCitasHoraMañana(1);
        h.setActivo(true);
        horarios.save(h);
        cita("Marta García López", d, 10);
        assertThat(datos.para("correo")).contains(": 09:00, 11:00\n").doesNotContain("no lo des por seguro");
    }

    @Test
    void marketingYRedesNoVenANingunCliente() {
        LocalDate hoy = LocalDate.now(AgenciaDatosService.ZONA);
        cita("Marta García López", hoy.minusDays(20), 10);
        cita("Marta García López", hoy.minusDays(10), 10);
        for (String s : List.of("marketing", "publicidad", "redes")) {
            assertThat(datos.para(s)).doesNotContain("Marta", "García", "600111222").contains("ÚLTIMAS 8 SEMANAS: 2");
        }
        assertThat(datos.para("marketing")).contains("EN EL ÚLTIMO AÑO: 1", "una sola vez: 0", "hace menos de 1 mes 1");
    }

    @Test
    void cuentasDelTrimestre() throws Exception {
        Factura f = new Factura();
        f.setNumero("2026-1"); f.setAnio(2026); f.setNumeroSecuencial(1);
        f.setFecha(LocalDate.of(2026, 5, 10)); f.setClienteNombre("Talleres Ruiz"); f.setClienteNif("B12345678");
        f.setBaseImponible(new BigDecimal("100.00")); f.setImporteIva(new BigDecimal("21.00")); f.setTotal(new BigDecimal("121.00"));
        facturas.save(f);
        FacturaRecibida r = new FacturaRecibida();
        r.setNumeroFactura("A-7"); r.setProveedorNombre("Químicos Sur"); r.setCategoria(CategoriaGasto.PRODUCTOS); r.setConcepto("Champú");
        r.setFechaFactura(LocalDate.of(2026, 6, 30)); r.setFechaVencimiento(LocalDate.of(2026, 7, 15));
        r.setBaseImponible(new BigDecimal("50.00")); r.setCuotaIva(new BigDecimal("10.50")); r.setTotal(new BigDecimal("60.50"));
        recibidas.save(r);

        mvc.perform(con(get("/api/agencia/cuentas?anio=2026&trimestre=2"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.trimestre.ingresosBase").value(100.0))
                .andExpect(jsonPath("$.trimestre.ivaRepercutido").value(21.0))
                .andExpect(jsonPath("$.trimestre.ivaSoportado").value(10.5))
                .andExpect(jsonPath("$.trimestre.liquidacionIva").value(10.5))
                .andExpect(jsonPath("$.trimestre.gastosPorCategoria.Productos").value(60.5))
                .andExpect(jsonPath("$.cobros[0].nombre").value("Talleres Ruiz"))
                .andExpect(jsonPath("$.pagos[0].vence").value("2026-07-15"));
        mvc.perform(con(get("/api/agencia/cuentas?anio=2026&trimestre=5"))).andExpect(status().is4xxClientError());
        assertThat(datos.para("facturas")).contains("factura 2026-1 |", "121,00 €", "compra " + r.getId() + " |", "VENCIDA el 15/07/2026")
                .doesNotContain("Talleres", "Químicos", "A-7", "B12345678");
    }

    @Test
    void elPanelEnsenaQuienEsCadaReferencia() throws Exception {
        Cita c = cita("Marta García López", LocalDate.now(AgenciaDatosService.ZONA), 10);
        String e = "{\"sector\":\"correo\",\"peticion\":\"Repasa\",\"partes\":[{\"a\":\"Leo\",\"t\":\"Llama a la Reserva nº " + c.getId()
                + ". La reserva " + c.getId() + " y la reserva 999999.\"}]}";
        mvc.perform(con(put("/api/agencia/encargos/abc12345")).content(e)).andExpect(status().isOk());
        mvc.perform(con(get("/api/agencia/encargos/abc12345/referencias"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].quien").value("Marta García López, 600111222"));
        String guardado = mvc.perform(con(get("/api/agencia/encargos"))).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertThat(guardado).doesNotContain("Marta");
    }

    @Test
    void elTopeDiarioCortaAntesDeLlamarALaIa() throws Exception {
        for (int i = 0; i < 3; i++) mvc.perform(con(post("/api/agencia/trabajar")).content(encargo("redes"))).andExpect(status().isOk());
        mvc.perform(con(post("/api/agencia/trabajar")).content(encargo("redes")))
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.codigo").value("TOPE"));
        assertThat(PETICIONES).hasSize(3);
        assertThat(usos.findAll().get(0).getTokensEntrada()).isEqualTo(360);
        mvc.perform(con(get("/api/agencia/estado"))).andExpect(jsonPath("$.usadasHoy").value(3)).andExpect(jsonPath("$.tope").value(3));
    }

    @Test
    void siLaIaFallaSeAvisa() throws Exception {
        estadoIa = 529;
        mvc.perform(con(post("/api/agencia/trabajar")).content(encargo("redes")))
                .andExpect(status().isBadGateway()).andExpect(jsonPath("$.codigo").value("IA_NO_DISPONIBLE"));
        mvc.perform(con(post("/api/agencia/trabajar")).content(encargo("otro"))).andExpect(status().is4xxClientError());
    }

    @Test
    void guardaEditaYBorraBorradoresYFicha() throws Exception {
        String e = "{\"sector\":\"redes\",\"peticion\":\"Reel\",\"partes\":[{\"a\":\"Mía\",\"i\":2,\"puesto\":\"Guiones\",\"t\":\"Hola\"}],\"estado\":\"revisar\"}";
        mvc.perform(con(put("/api/agencia/encargos/abc12345")).content(e)).andExpect(status().isOk());
        mvc.perform(con(put("/api/agencia/encargos/abc12345")).content(e.replace("revisar", "aprobado"))).andExpect(status().isOk());
        JsonNode l = mapper.readTree(mvc.perform(con(get("/api/agencia/encargos"))).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
        assertThat(l).hasSize(1);
        assertThat(l.get(0).path("estado").asText()).isEqualTo("aprobado");
        assertThat(l.get(0).path("partes").get(0).path("a").asText()).isEqualTo("Mía");
        assertThat(l.get(0).path("creado").asLong()).isCloseTo(System.currentTimeMillis(), org.assertj.core.data.Offset.offset(60_000L));
        mvc.perform(con(delete("/api/agencia/encargos/abc12345"))).andExpect(status().isNoContent());
        assertThat(encargos.count()).isZero();

        mvc.perform(con(put("/api/agencia/ficha")).content("{\"tono\":\"Cercano y con humor\"}")).andExpect(status().isOk());
        mvc.perform(con(get("/api/agencia/ficha"))).andExpect(jsonPath("$.tono").value("Cercano y con humor"));
        mvc.perform(con(post("/api/agencia/trabajar")).content(encargo("redes"))).andExpect(status().isOk());
        assertThat(PETICIONES.get(0)).contains("Cercano y con humor");
    }
}
