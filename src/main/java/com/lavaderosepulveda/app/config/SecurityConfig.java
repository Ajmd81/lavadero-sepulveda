package com.lavaderosepulveda.app.config;

import jakarta.servlet.DispatcherType;

import com.lavaderosepulveda.app.security.JwtAuthFilter;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

/**
 * Configuración de seguridad centralizada para la aplicación.
 *
 * Estructura de acceso:
 * 1. PÚBLICOS (API):
 *    - /api/auth/login, /api/auth/logout
 *    - GET  /api/vehicle/**, /api/dias-cerrados/**, /api/enums/**
 *    - GET  /api/citas/horarios-disponibles  (solo huecos, sin datos personales)
 *    - POST /api/citas                       (crear cita desde la web)
 *    - POST /api/citas/publico/{uuid}/cancelar (el cliente cancela su cita desde la app)
 *    - POST /api/chatbot/message
 * 2. PROTEGIDOS: Todo /api/** restante requiere JWT
 *    (incluye GET /api/citas, que devuelve datos personales de clientes)
 * 3. ADMIN: /admin/** (requiere sesión)
 * 4. ESTÁTICOS: /css/**, /js/**, etc.
 * 5. SEO: /robots.txt, /sitemap.xml y URLs antiguas (.html) que redirigen con 301
 */
@Configuration
@EnableWebSecurity
public class SecurityConfig {

    private final JwtAuthFilter jwtAuthFilter;

    @Value("${app.cors.allowed-origins}")
    private String allowedOriginsStr;

    public SecurityConfig(JwtAuthFilter jwtAuthFilter) {
        this.jwtAuthFilter = jwtAuthFilter;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();

        List<String> origins = Arrays.asList(allowedOriginsStr.split(","));
        configuration.setAllowedOrigins(origins);

        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"));
        configuration.setAllowedHeaders(Arrays.asList("*"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))

                // ─── Headers de seguridad HTTP ──────────────────────────────────────
                .headers(headers -> headers
                        .frameOptions(frame -> frame.deny())
                        .httpStrictTransportSecurity(hsts -> hsts
                                .includeSubDomains(true)
                                .maxAgeInSeconds(31536000))
                        .contentTypeOptions(ct -> {})
                        .referrerPolicy(referrer -> referrer
                                .policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                        .contentSecurityPolicy(csp -> csp.policyDirectives(
                                "default-src 'self'; " +
                                "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; " +
                                "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com; " +
                                "font-src 'self' https://cdnjs.cloudflare.com; " +
                                "img-src 'self' data:; " +
                                "frame-src https://www.google.com https://maps.google.com; " +
                                "connect-src 'self' https://lavadero-sepulveda-production.up.railway.app; " +
                                "frame-ancestors 'none'"
                        ))
                )

                // ─── AUTORIZACIÓN ──────────────────────────────────────────────────
                .authorizeHttpRequests(authz -> authz
                        // 1️⃣ PÚBLICOS - API sin autenticación (solo los métodos necesarios)
                        // ──────────────────────────────────────────────────────────────
                        .requestMatchers("/api/auth/login").permitAll()
                        .requestMatchers("/api/auth/logout").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/vehicle/**").permitAll()
                        // Solo las fechas: /rango devuelve también el "motivo", que es interno
                        .requestMatchers(HttpMethod.GET, "/api/dias-cerrados/fechas-cerradas").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/enums/**").permitAll()  // Tipos de pago y lavado
                        .requestMatchers(HttpMethod.GET, "/api/citas/horarios-disponibles").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/citas").permitAll()    // Crear cita pública
                        // Estado de una cita por su UUID público (app de clientes): sin datos personales
                        .requestMatchers(HttpMethod.GET, "/api/citas/publico/*").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/citas/publico/*/cancelar").permitAll() // La app cancela con el UUID
                        .requestMatchers(HttpMethod.POST, "/api/chatbot/message").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/chatbot/modo").permitAll()   // Agente IA activo o no

                        // 2️⃣ PROTEGIDOS - Todo /api/** restante requiere JWT
                        //    (GET /api/citas, escritura en dias-cerrados, etc.)
                        // ─────────────────────────────────────────────────
                        .requestMatchers("/api/**").authenticated()

                        // 3️⃣ PÚBLICOS - Páginas Thymeleaf
                        // ─────────────────────────────────
                        .requestMatchers(
                                "/",
                                "/nueva-cita",
                                "/guardar-cita",
                                "/confirmacion",
                                "/horarios-disponibles",
                                "/horario",
                                "/galeria",
                                "/productos",
                                "/tarifas",
                                "/policy",
                                "/aviso-legal",
                                "/privacidad",
                                "/cookies",
                                "/baja",
                                "/resena"
                        ).permitAll()

                        // 4️⃣ ESTÁTICOS
                        // ──────────────
                        .requestMatchers("/css/**", "/js/**", "/images/**", "/fonts/**", "/favicon.ico").permitAll()

                        // 4️⃣.1 SEO - robots, sitemap y URLs antiguas (LegacyRedirectController)
                        // ─────────────────────────────────────────────────────────────────────
                        .requestMatchers(
                                "/robots.txt",
                                "/sitemap.xml",
                                "/index.html",
                                "/index.php",
                                "/contacto.html",
                                "/horario.html",
                                "/horarios.html",
                                "/galeria.html",
                                "/productos.html",
                                "/tarifas.html",
                                "/precios.html",
                                "/reservas.html",
                                "/cita.html"
                        ).permitAll()

                        // 5️⃣ ADMIN - Requiere sesión
                        // ───────────────────────────
                        .requestMatchers("/admin/**").authenticated()

                        // 6️⃣ ERRORES y verificación de Google Search Console
                        // ────────────────────────────────────────────────────
                        .dispatcherTypeMatchers(DispatcherType.ERROR, DispatcherType.FORWARD).permitAll()
                        .requestMatchers("/error", "/google33709fbb5cab4955.html").permitAll()

                        // 7️⃣ LO DEMÁS: cerrado por defecto (seguridad por defecto, art. 25 RGPD).
                        //    Cualquier ruta nueva hay que declararla arriba de forma explícita.
                        // ──────────────────────────────────────────────────────────────────
                        .anyRequest().denyAll()
                )

                // ─── Form Login (para /admin/**) ───────────────────────────────────
                .formLogin(form -> form
                        .loginPage("/admin/login")
                        .loginProcessingUrl("/admin/login")
                        .defaultSuccessUrl("/admin/citas-por-estado", true)
                        .failureUrl("/admin/login?error=true")
                        .permitAll()
                )

                // ─── Logout ───────────────────────────────────────────────────────
                .logout(logout -> logout
                        .logoutUrl("/admin/logout")
                        .logoutSuccessUrl("/admin/login?logout=true")
                        .invalidateHttpSession(true)
                        .deleteCookies("JSESSIONID")
                        .permitAll()
                )

                // ─── API sin autenticar → 401 (no redirigir a /admin/login) ────────
                .exceptionHandling(ex -> ex.defaultAuthenticationEntryPointFor(
                        new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED),
                        request -> request.getRequestURI().startsWith("/api/")
                ))

                // ─── CSRF (Deshabilitado para API, habilitado para form login) ─────
                .csrf(csrf -> csrf.ignoringRequestMatchers("/api/**"))

                // ─── JWT Filter (ANTES de UsernamePasswordAuthenticationFilter) ─────
                .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}