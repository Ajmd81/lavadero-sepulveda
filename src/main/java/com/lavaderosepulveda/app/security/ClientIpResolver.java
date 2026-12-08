package com.lavaderosepulveda.app.security;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Obtiene la IP real del cliente para los rate limiters.
 *
 * En Railway, el proxy de entrada SOBRESCRIBE la cabecera X-Real-IP con la IP
 * del cliente en cada petición, así que quien llama no puede falsificarla.
 * X-Forwarded-For NO es fiable: su primer valor lo puede inventar el cliente
 * (y con server.forward-headers-strategy=framework, request.getRemoteAddr()
 * también sale de ese primer valor).
 *
 * Si no hay X-Real-IP (desarrollo local), se usa la IP de la conexión.
 */
public final class ClientIpResolver {

    private static final String X_REAL_IP = "X-Real-IP";
    private static final int MAX_LONGITUD_IP = 45; // IPv6 completa

    private ClientIpResolver() {
    }

    public static String obtenerIp(HttpServletRequest request) {
        String realIp = request.getHeader(X_REAL_IP);
        if (realIp != null) {
            realIp = realIp.trim();
            if (!realIp.isEmpty() && realIp.length() <= MAX_LONGITUD_IP && realIp.matches("[0-9a-fA-F.:]+")) {
                return realIp;
            }
        }
        return ipDeLaConexion(request);
    }

    /**
     * IP real del socket. Se desenvuelve la petición porque el ForwardedHeaderFilter
     * de Spring (forward-headers-strategy=framework) sustituye getRemoteAddr()
     * por el primer valor de X-Forwarded-For, que el cliente puede inventar.
     */
    private static String ipDeLaConexion(HttpServletRequest request) {
        jakarta.servlet.ServletRequest actual = request;
        while (actual instanceof jakarta.servlet.ServletRequestWrapper wrapper) {
            actual = wrapper.getRequest();
        }
        return actual.getRemoteAddr();
    }
}
