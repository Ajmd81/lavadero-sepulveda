/**
 * Cliente HTTP de la API de Lavadero Sepúlveda (equivale a RetrofitClient.kt).
 * La URL sale de EXPO_PUBLIC_API_URL (.env); nunca va escrita en el código.
 */

const TIEMPO_MAXIMO_MS = 20_000;

/** No hubo respuesta del servidor (sin red, DNS, tiempo agotado…): se trata como «sin conexión». */
export class SinRespuestaError extends Error {}

export function urlBase(): string {
  // Expo solo sustituye la variable si se lee literalmente así (nada de desestructurar).
  const url = process.env.EXPO_PUBLIC_API_URL;
  if (!url) {
    throw new Error('Falta EXPO_PUBLIC_API_URL: copia .env.example a .env y pon la URL del servidor.');
  }
  return url.endsWith('/') ? url : `${url}/`;
}

/** fetch con límite de 20 s; un fallo de red o de tiempo lanza SinRespuestaError. */
export async function peticion(ruta: string, init: RequestInit = {}): Promise<Response> {
  const url = urlBase() + ruta.replace(/^\//, '');
  const control = new AbortController();
  const temporizador = setTimeout(() => control.abort(), TIEMPO_MAXIMO_MS);
  try {
    return await fetch(url, {
      ...init,
      signal: control.signal,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
    });
  } catch (e) {
    throw new SinRespuestaError(e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(temporizador);
  }
}

/** Lee el cuerpo JSON; null si no hay o no es JSON. */
export async function leerJson<T>(respuesta: Response): Promise<T | null> {
  try {
    const texto = await respuesta.text();
    return texto ? (JSON.parse(texto) as T) : null;
  } catch {
    return null;
  }
}
