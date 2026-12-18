package com.lavaderosepulveda.app.controller.web;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

import java.net.URI;

/**
 * Páginas legales obligatorias: Aviso Legal (LSSI art. 10),
 * Política de Privacidad (RGPD arts. 13-14) y Política de Cookies (LSSI art. 22.2).
 * Sustituye al antiguo PolicyController.
 */
@Controller
public class LegalController {

    @GetMapping("/aviso-legal")
    public String avisoLegal() {
        return "aviso-legal";
    }

    @GetMapping("/privacidad")
    public String privacidad() {
        return "privacidad";
    }

    @GetMapping("/cookies")
    public String cookies() {
        return "cookies";
    }

    /** La antigua URL /policy redirige con 301 a la nueva política de privacidad. */
    @GetMapping("/policy")
    public ResponseEntity<Void> policyAntigua() {
        HttpHeaders headers = new HttpHeaders();
        headers.setLocation(URI.create("/privacidad"));
        return new ResponseEntity<>(headers, HttpStatus.MOVED_PERMANENTLY);
    }
}
