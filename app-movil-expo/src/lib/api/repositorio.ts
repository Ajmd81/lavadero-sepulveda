/**
 * Fuente de datos de la app (equivale a repository/CitaRepository.kt): mismos resultados y mensajes.
 *
 * - Reservar SIEMPRE pasa por el servidor: si no responde, la cita no se guarda.
 * - «Mis citas» son las reservadas desde este móvil y aceptadas por el servidor.
 */
import NetInfo from '@react-native-community/netinfo';

import { catalogoRespaldo, descripcionLavado, type OpcionLavado } from '../catalogo';
import { crearCatalogo, type MarcaCoche } from '../coches';
import { guardarCita, citasConsultables, EstadosCita, type Cita, type CitaNueva } from '../db';
import { hoyIso } from '../formatos';
import { leerJson, peticion, SinRespuestaError } from './cliente';
import type { CitaRemota, EstadoCitaRemoto, TipoLavadoRemoto } from './tipos';
import { NEGOCIO, T } from '@/textos/es';

/** Resultado de una operación con el servidor, con un mensaje listo para mostrar. */
export type Resultado<T> =
  | { ok: true; valor: T }
  | {
      ok: false;
      mensaje: string;
      sinConexion: boolean;
      /** Código HTTP, si el servidor respondió (409 = hora ocupada; 429 = demasiados intentos). */
      codigo?: number;
    };

/** Catálogo de lavados. local = no se pudo descargar y se usa el de la app (precios sin confirmar). */
export interface Catalogo {
  opciones: OpcionLavado[];
  local: boolean;
}

const ok = <T,>(valor: T): Resultado<T> => ({ ok: true, valor });
const error = (mensaje: string, sinConexion = false, codigo?: number): Resultado<never> => ({
  ok: false,
  mensaje,
  sinConexion,
  codigo,
});

/** ¿Hay red? Si NetInfo no sabe aún (null), se intenta igualmente. */
export async function hayConexion(): Promise<boolean> {
  try {
    const estado = await NetInfo.fetch();
    return estado.isConnected !== false;
  } catch {
    return true;
  }
}

/** Datos del formulario para crear la cita. */
export type DatosReserva = Omit<
  CitaNueva,
  'estado' | 'remoteId' | 'publicId' | 'creadaEn' | 'pagoRecibido' | 'comprobadaEn' | 'canceladaPorCliente'
>;

/** Envía la cita al servidor y, solo si la acepta, la guarda en «Mis citas». */
export async function reservar(datos: DatosReserva): Promise<Resultado<Cita>> {
  if (!(await hayConexion())) return error(T.sinConexionReservar, true);
  try {
    const cuerpoEnvio: CitaRemota = {
      id: null,
      fecha: datos.fecha,
      hora: datos.hora,
      nombre: datos.nombreCliente,
      email: datos.email,
      telefono: datos.telefono,
      modeloVehiculo: datos.modeloCoche,
      tipoLavado: datos.tipoLavado,
    };
    const r = await peticion('api/citas', { method: 'POST', body: JSON.stringify(cuerpoEnvio) });
    const cuerpo = await leerJson<CitaRemota & Record<string, unknown>>(r);
    if (r.ok && cuerpo) {
      const ahora = Date.now();
      const nueva: CitaNueva = {
        ...datos,
        estado: typeof cuerpo.estado === 'string' && cuerpo.estado.trim() ? cuerpo.estado : EstadosCita.PENDIENTE,
        remoteId: typeof cuerpo.id === 'number' ? cuerpo.id : null,
        publicId: typeof cuerpo.publicId === 'string' ? cuerpo.publicId : null,
        creadaEn: ahora,
        pagoRecibido: false,
        // Recién creada en el servidor: este estado sí es el real.
        comprobadaEn: ahora,
        canceladaPorCliente: false,
      };
      const id = await guardarCita(nueva);
      return ok({ ...nueva, id });
    }
    if (r.status === 409) return error(T.errorHoraOcupada, false, 409);
    if (r.status === 429) return error(T.errorDemasiadosIntentos, false, 429);
    if (r.status >= 400 && r.status < 500) {
      const detalle = mensajeDeError(cuerpo);
      return error(detalle ? T.errorDatos(detalle) : T.errorNoEnviada, false, r.status);
    }
    console.warn('Error del servidor al reservar:', r.status);
    return error(T.errorServidor(NEGOCIO.telefonoVisible), false, r.status);
  } catch (e) {
    if (e instanceof SinRespuestaError) return error(T.errorNoEnviada, true);
    console.warn('Error inesperado al reservar', e);
    return error(T.errorNoEnviada);
  }
}

/** Horas libres de un día (ISO). Distingue «no hay huecos» (lista vacía) de «no se pudo consultar». */
export async function horasLibres(fechaIso: string): Promise<Resultado<string[]>> {
  if (!(await hayConexion())) return error(T.errorHoraNoCargada, true);
  try {
    const r = await peticion(`api/citas/horarios-disponibles?fecha=${encodeURIComponent(fechaIso)}`);
    const horas = await leerJson<unknown>(r);
    if (r.ok && Array.isArray(horas)) return ok(horas.filter((h): h is string => typeof h === 'string'));
    return error(T.errorHoraNoCargada);
  } catch (e) {
    return error(T.errorHoraNoCargada, e instanceof SinRespuestaError);
  }
}

/** Catálogo de lavados con precio; si el servidor no responde, el de la app. */
export async function tiposLavado(): Promise<Catalogo> {
  try {
    const r = await peticion('api/enums/tipos-lavado');
    const tipos = await leerJson<TipoLavadoRemoto[]>(r);
    if (r.ok && Array.isArray(tipos) && tipos.length > 0) {
      return {
        opciones: tipos
          .filter((t) => typeof t?.valor === 'string' && typeof t?.precio === 'number')
          .map((t) => ({
            valor: t.valor,
            nombre: t.descripcion || t.valor,
            precio: t.precio,
            descripcion: descripcionLavado(t.valor),
          })),
        local: false,
      };
    }
  } catch (e) {
    console.warn('Catálogo de lavados no disponible, uso el local', e);
  }
  return { opciones: catalogoRespaldo(), local: true };
}

/** Marcas y modelos de coche, ya ordenados y sin repetidos. */
export async function marcasCoche(): Promise<Resultado<MarcaCoche[]>> {
  try {
    const r = await peticion('api/vehicle/brands-models');
    const cuerpo = await leerJson<Record<string, unknown>>(r);
    if (r.ok && cuerpo && typeof cuerpo === 'object') {
      const marcas = crearCatalogo(cuerpo);
      if (marcas.length > 0) return ok(marcas);
    }
    return error(T.errorCochesNoCargados);
  } catch (e) {
    return error(T.errorCochesNoCargados, e instanceof SinRespuestaError);
  }
}

/**
 * Códigos de los lavados que ofrece el servidor para un modelo (los de su tamaño y los generales).
 * Si el modelo está repetido con tamaños distintos, los de todos: el cliente ve cuál es el suyo.
 */
export async function lavadosDeModelo(ids: readonly number[]): Promise<Resultado<string[]>> {
  try {
    const listas = await Promise.all(
      ids.map(async (id) => {
        const r = await peticion(`api/vehicle/classify-by-id?id=${id}`);
        const cuerpo = await leerJson<{ availableServices?: unknown }>(r);
        if (!r.ok || !Array.isArray(cuerpo?.availableServices)) return null;
        // Según la versión del servidor, cada lavado es su código o un objeto con «name».
        return cuerpo.availableServices
          .map((s) => (typeof s === 'string' ? s : s?.name))
          .filter((s): s is string => typeof s === 'string');
      }),
    );
    // Si falta alguna respuesta la lista podría estar incompleta: mejor reintentar.
    if (listas.some((l) => !l?.length)) return error(T.errorLavadosNoCargados);
    return ok([...new Set(listas.flatMap((l) => l ?? []))]);
  } catch (e) {
    return error(T.errorLavadosNoCargados, e instanceof SinRespuestaError);
  }
}

/** Días cerrados (ISO). Si falla, vacío: el servidor no ofrecerá horas ese día. */
export async function diasCerrados(inicioIso: string, finIso: string): Promise<string[]> {
  try {
    const r = await peticion(
      `api/dias-cerrados/fechas-cerradas?inicio=${encodeURIComponent(inicioIso)}&fin=${encodeURIComponent(finIso)}`,
    );
    const dias = await leerJson<unknown>(r);
    return r.ok && Array.isArray(dias) ? dias.filter((d): d is string => typeof d === 'string') : [];
  } catch (e) {
    console.warn('No se pudieron cargar los días cerrados', e);
    return [];
  }
}

/**
 * Pregunta al servidor el estado real de las citas próximas y lo guarda.
 * Ok(número de citas comprobadas) o Error si no hubo forma de preguntar.
 * Una cita que el servidor no encuentra (o un servidor sin este servicio) se deja como está.
 */
export async function sincronizarEstados(): Promise<Resultado<number>> {
  if (!(await hayConexion())) return error(T.estadoSinComprobar, true);
  const citas = await citasConsultables(hoyIso());
  let comprobadas = 0;
  let fallos = 0;
  for (const cita of citas) {
    if (!cita.publicId) continue;
    try {
      const r = await peticion(`api/citas/publico/${encodeURIComponent(cita.publicId)}`);
      const cuerpo = await leerJson<EstadoCitaRemoto>(r);
      if (!r.ok || !cuerpo) {
        if (r.status >= 500) fallos++;
        continue;
      }
      const estadoServidor = cuerpo.estado?.trim();
      if (!estadoServidor) continue;
      const pagado = cuerpo.pagoAdelantado === true;
      // «Bizum anotado» se mantiene mientras el lavadero no lo registre.
      const estado =
        estadoServidor === EstadosCita.PENDIENTE && !pagado && cita.estado === EstadosCita.PAGO_ENVIADO
          ? EstadosCita.PAGO_ENVIADO
          : estadoServidor;
      await guardarCita({
        ...cita,
        estado,
        pagoRecibido: pagado,
        comprobadaEn: Date.now(),
        canceladaPorCliente: cuerpo.canceladaPorCliente === true,
      });
      comprobadas++;
    } catch (e) {
      if (e instanceof SinRespuestaError) return error(T.estadoSinComprobar, true);
      console.warn('No se pudo comprobar el estado de una cita', e);
      fallos++;
    }
  }
  return comprobadas === 0 && fallos > 0 ? error(T.estadoSinComprobar) : ok(comprobadas);
}

/**
 * Cancela la cita en el lavadero con el motivo elegido y el comentario, y la guarda como cancelada.
 * 409 = ya no se puede (plazo o estado): se enseña el mensaje del servidor, que dice qué hacer.
 */
export async function cancelarCita(cita: Cita, motivo: string, comentario: string): Promise<Resultado<Cita>> {
  if (!cita.publicId) return error(T.errorCancelar(NEGOCIO.telefonoVisible));
  if (!(await hayConexion())) return error(T.errorCancelarSinConexion, true);
  try {
    const r = await peticion(`api/citas/publico/${encodeURIComponent(cita.publicId)}/cancelar`, {
      method: 'POST',
      body: JSON.stringify({ motivo, comentario: comentario.trim() }),
    });
    const cuerpo = await leerJson<EstadoCitaRemoto & Record<string, unknown>>(r);
    if (r.ok) {
      const cancelada: Cita = {
        ...cita,
        estado: EstadosCita.CANCELADA,
        pagoRecibido: cuerpo?.pagoAdelantado === true || cita.pagoRecibido,
        comprobadaEn: Date.now(),
        canceladaPorCliente: true,
      };
      await guardarCita(cancelada);
      return ok(cancelada);
    }
    const detalle = mensajeDeError(cuerpo);
    if ((r.status === 400 || r.status === 409) && detalle) return error(detalle, false, r.status);
    console.warn('Error del servidor al cancelar:', r.status);
    return error(T.errorCancelar(NEGOCIO.telefonoVisible), false, r.status);
  } catch (e) {
    if (e instanceof SinRespuestaError) return error(T.errorCancelarSinConexion, true);
    console.warn('Error inesperado al cancelar', e);
    return error(T.errorCancelar(NEGOCIO.telefonoVisible));
  }
}

/**
 * Mensaje legible del cuerpo de error del servidor: {"error": "..."} o {"mensaje": "campo: texto; ..."}.
 * De las validaciones se queda con el primer mensaje, sin el nombre del campo.
 */
export function mensajeDeError(cuerpo: Record<string, unknown> | null): string | null {
  if (!cuerpo || typeof cuerpo !== 'object') return null;
  const texto = (['error', 'mensaje', 'message'] as const)
    .map((clave) => cuerpo[clave])
    .find((v): v is string => typeof v === 'string');
  if (!texto) return null;
  const primero = texto.split(';')[0];
  const i = primero.indexOf(': ');
  const limpio = (i >= 0 ? primero.slice(i + 2) : primero).trim();
  return limpio || null;
}
