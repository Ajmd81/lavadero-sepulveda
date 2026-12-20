package com.lavaderosepulveda.app.controller.web;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * www.lavaderosepulveda.es/resena
 *
 * Enlace corto que se manda por WhatsApp al completar una cita.
 * WhatsApp lee los metadatos Open Graph de esta página (título, texto e imagen
 * en español) para la vista previa; el cliente es redirigido al formulario
 * de reseñas de Google.
 *
 * El enlace de Google se configura en Railway con la variable APP_RESENAS_GOOGLE_URL.
 */
@Controller
public class ResenaController {

    @Value("${app.resenas.google-url:https://g.page/r/PON_AQUI_TU_ID/review}")
    private String enlaceGoogle;

    @GetMapping("/resena")
    public String resena(Model model) {
        model.addAttribute("enlaceGoogle", enlaceGoogle);
        return "resena";
    }
}
