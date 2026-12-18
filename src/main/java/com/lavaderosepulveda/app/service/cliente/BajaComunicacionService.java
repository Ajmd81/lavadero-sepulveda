package com.lavaderosepulveda.app.service.cliente;

import com.lavaderosepulveda.app.model.cliente.BajaComunicacion;
import com.lavaderosepulveda.app.repository.cliente.BajaComunicacionRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Base64;
import java.util.Locale;

/**
 * Bajas de comunicaciones no imprescindibles (email de recuperación del agente).
 *
 * El enlace de baja lleva el email y una firma HMAC, para que nadie pueda dar de baja
 * a otra persona cambiando la URL. No hace falta guardar tokens en la base de datos.
 */
@Service
public class BajaComunicacionService {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(BajaComunicacionService.class);

    private static final ZoneId ZONA = ZoneId.of("Europe/Madrid");
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64D = Base64.getUrlDecoder();

    private final BajaComunicacionRepository repository;
    private final byte[] secreto;
    private final String webBaseUrl;

    public BajaComunicacionService(BajaComunicacionRepository repository,
                                   @Value("${app.bajas.secret:}") String secretoBajas,
                                   @Value("${jwt.secret}") String secretoJwt,
                                   @Value("${app.web.base-url:https://www.lavaderosepulveda.es}") String webBaseUrl) {
        this.repository = repository;
        if (secretoBajas == null || secretoBajas.isBlank()) {
            // Arranca igualmente para no tumbar la web, pero avisa: hay que definir BAJAS_SECRET
            log.warn("BAJAS_SECRET no definida: los enlaces de baja se firman con una clave derivada del JWT. "
                    + "Define BAJAS_SECRET en Railway (aleatoria, ≥32 caracteres).");
            this.secreto = ("bajas:" + secretoJwt).getBytes(StandardCharsets.UTF_8);
        } else {
            this.secreto = secretoBajas.getBytes(StandardCharsets.UTF_8);
        }
        this.webBaseUrl = webBaseUrl;
    }

    public static String normalizar(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    public boolean estaDeBaja(String email) {
        String e = normalizar(email);
        return !e.isEmpty() && repository.existsByEmail(e);
    }

    /** URL que se incluye en el pie de los emails no imprescindibles. */
    public String urlBaja(String email) {
        String e = normalizar(email);
        return webBaseUrl + "/baja?e=" + B64.encodeToString(e.getBytes(StandardCharsets.UTF_8))
                + "&t=" + firmar(e);
    }

    /** Devuelve el email si el enlace es válido; null si está manipulado. */
    public String verificar(String emailB64, String token) {
        if (emailB64 == null || token == null) return null;
        try {
            String e = normalizar(new String(B64D.decode(emailB64), StandardCharsets.UTF_8));
            if (e.isEmpty()) return null;
            boolean ok = MessageDigest.isEqual(
                    firmar(e).getBytes(StandardCharsets.UTF_8), token.getBytes(StandardCharsets.UTF_8));
            return ok ? e : null;
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    @Transactional
    public void darDeBaja(String email) {
        String e = normalizar(email);
        if (!e.isEmpty() && !repository.existsByEmail(e)) {
            repository.save(new BajaComunicacion(e, LocalDateTime.now(ZONA)));
        }
    }

    private String firmar(String email) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secreto, "HmacSHA256"));
            return B64.encodeToString(mac.doFinal(email.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception ex) {
            throw new IllegalStateException("No se pudo firmar el enlace de baja", ex);
        }
    }
}
