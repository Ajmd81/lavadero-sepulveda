package com.lavaderosepulveda.app.controller.web;

import com.lavaderosepulveda.app.service.cliente.BajaComunicacionService;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;

/**
 * Baja de comunicaciones no imprescindibles desde el enlace del pie del email.
 * GET muestra la confirmación y POST la ejecuta, para que los antivirus de correo
 * que abren los enlaces no den de baja a nadie sin querer.
 */
@Controller
public class BajaController {

    private final BajaComunicacionService bajas;

    public BajaController(BajaComunicacionService bajas) {
        this.bajas = bajas;
    }

    @GetMapping("/baja")
    public String confirmar(@RequestParam(value = "e", required = false) String e,
                            @RequestParam(value = "t", required = false) String t,
                            Model model) {
        String email = bajas.verificar(e, t);
        model.addAttribute("valido", email != null);
        model.addAttribute("email", email);
        model.addAttribute("e", e);
        model.addAttribute("t", t);
        model.addAttribute("hecho", false);
        return "baja";
    }

    @PostMapping("/baja")
    public String ejecutar(@RequestParam("e") String e, @RequestParam("t") String t, Model model) {
        String email = bajas.verificar(e, t);
        if (email != null) {
            bajas.darDeBaja(email);
        }
        model.addAttribute("valido", email != null);
        model.addAttribute("email", email);
        model.addAttribute("hecho", email != null);
        return "baja";
    }
}
