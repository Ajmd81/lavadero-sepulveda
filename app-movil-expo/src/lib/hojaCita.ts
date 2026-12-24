/**
 * Qué muestra la hoja de una cita (HojaCita.kt), sin interfaz:
 * - Confirmación, justo después de reservar: cuándo, dónde y el Bizum con sus datos para copiar.
 * - Detalle, desde «Mis citas»: lo mismo, el estado comprobado con el lavadero y las acciones.
 */
import { EstadosCita, type Cita } from './db';
import { fechaLargaMayuscula, hoyIso, precio as formatoPrecio } from './formatos';
import { momento, plazoBizum } from './plazoBizum';
import { NEGOCIO, T } from '@/textos/es';

export type ModoHoja = 'confirmacion' | 'detalle';

export type AccionHoja =
  | 'bizumHecho'
  | 'loHareLuego'
  | 'verMisCitas'
  | 'hecho'
  | 'repetir'
  | 'quitar'
  | 'llamar'
  | 'cancelar';

/** Hasta cuántas horas antes se puede cancelar desde la app (igual que el servidor); después, llamando. */
export const HORAS_MINIMAS_CANCELAR = 2;

export interface Boton {
  accion: AccionHoja;
  texto: string;
}

export interface DatosPago {
  explicacion: string;
  /** «12,50 €» para ver y «12,50» para copiar (Bizum solo admite el número). */
  importe: string;
  importeCopia: string;
  numero: string;
  numeroCopia: string;
  concepto: string;
}

export interface ContenidoHoja {
  titulo: string;
  cuando: string;
  servicio: string;
  /** Dónde: solo si todavía hay que ir. */
  mostrarDonde: boolean;
  pago: DatosPago | null;
  notas: string[];
  principal: Boton;
  secundario: Boton | null;
  terciario: Boton | null;
  /** «Cancelar la cita», aparte del resto: solo en el detalle y con tiempo de sobra. */
  cancelar: Boton | null;
}

const boton = (accion: AccionHoja): Boton => ({
  accion,
  texto: {
    bizumHecho: T.botonBizumHecho,
    loHareLuego: T.botonLoHareLuego,
    verMisCitas: T.botonVerMisCitas,
    hecho: T.botonHecho,
    repetir: T.botonRepetir,
    quitar: T.botonQuitarLista,
    llamar: T.botonLlamar,
    cancelar: T.botonCancelarCita,
  }[accion],
});

/**
 * ¿Puede el cliente cancelarla desde la app? Si está pendiente o confirmada, el lavadero la conoce
 * (tiene UUID público) y faltan al menos {@link HORAS_MINIMAS_CANCELAR} horas. La hora es la de España,
 * que es la del móvil del cliente.
 */
export function sePuedeCancelar(cita: Cita, ahora: Date = new Date()): boolean {
  const estados: string[] = [EstadosCita.PENDIENTE, EstadosCita.CONFIRMADA, EstadosCita.PAGO_ENVIADO];
  if (!estados.includes(cita.estado) || !cita.publicId) return false;
  const [a, m, d] = cita.fecha.split('-').map(Number);
  const [h, min] = cita.hora.split(':').map(Number);
  const limite = new Date(a, m - 1, d, h - HORAS_MINIMAS_CANCELAR, min);
  return ahora.getTime() <= limite.getTime();
}

/** ¿Pagó ya la señal (según el lavadero o según lo que anotó el cliente)? */
export function senalPagada(cita: Cita): boolean {
  return cita.pagoRecibido || cita.estado === EstadosCita.PAGO_ENVIADO;
}

/** ¿Falta el Bizum? Solo si está pendiente, sin pagar, no ha pasado y se sabe el importe y el concepto. */
export function faltaBizum(cita: Cita, precio: number | null, hoy: string = hoyIso()): boolean {
  return (
    cita.estado === EstadosCita.PENDIENTE &&
    !cita.pagoRecibido &&
    cita.fecha >= hoy &&
    cita.remoteId != null &&
    precio != null
  );
}

export function contenidoHoja(
  cita: Cita,
  modo: ModoHoja,
  lavado: string,
  precio: number | null,
  hoy: string = hoyIso(),
  ahora: Date = new Date(),
): ContenidoHoja {
  const pasada = cita.fecha < hoy;
  const cancelada = cita.estado === EstadosCita.CANCELADA || cita.estado === EstadosCita.NO_PRESENTADO;
  const falta = faltaBizum(cita, precio, hoy);
  const cancelable = modo === 'detalle' && !pasada && sePuedeCancelar(cita, ahora);

  let titulo = lavado;
  if (modo === 'confirmacion') {
    titulo = cita.estado === EstadosCita.PENDIENTE ? T.exitoTituloPendiente : T.exitoTitulo;
  }
  const servicio =
    modo === 'confirmacion' ? [lavado, cita.modeloCoche].filter((t) => t.trim()).join(' · ') : cita.modeloCoche;

  let pago: DatosPago | null = null;
  if (falta && precio != null && cita.remoteId != null) {
    const plazo = plazoBizum(cita.fecha, cita.hora, cita.creadaEn);
    const importe = formatoPrecio(precio / 2);
    pago = {
      explicacion: plazo ? T.pagoExplicacionPlazo(momento(plazo, hoy)) : T.pagoExplicacion,
      importe,
      importeCopia: importe.replace(/ €$/, ''),
      numero: NEGOCIO.telefonoVisible,
      numeroCopia: NEGOCIO.telefono,
      concepto: T.pagoConcepto(cita.remoteId),
    };
  }

  const notas: string[] = [];
  if (modo === 'confirmacion') {
    if (cita.email.trim()) notas.push(T.exitoEmail(cita.email));
  } else if (!pasada) {
    if (cancelada) {
      notas.push(cita.canceladaPorCliente ? T.detalleCanceladaPorTi : T.detalleCancelada(NEGOCIO.telefonoVisible));
    }
    else if (cita.estado === EstadosCita.PAGO_ENVIADO) notas.push(T.detallePagoEnviado);
    else if (cita.pagoRecibido) notas.push(T.detallePagoRecibido);
    notas.push(
      cita.comprobadaEn != null ? T.detalleComprobado(momento(new Date(cita.comprobadaEn), hoy)) : T.detalleEstadoLocal,
    );
    if (!cancelada) {
      notas.push(
        cancelable ? T.detalleCambiarSinCancelar(NEGOCIO.telefonoVisible) : T.detalleCambiar(NEGOCIO.telefonoVisible),
      );
    }
  }

  let botones: [AccionHoja, AccionHoja | null, AccionHoja | null];
  if (modo === 'confirmacion') {
    // Quien paga en el momento lo anota aquí mismo, sin ir a «Mis citas».
    botones = falta ? ['bizumHecho', 'loHareLuego', 'verMisCitas'] : ['hecho', 'verMisCitas', null];
  } else if (pasada) {
    botones = ['repetir', null, 'quitar'];
  } else if (falta) {
    botones = ['bizumHecho', 'llamar', 'quitar'];
  } else {
    botones = ['llamar', null, 'quitar'];
  }

  return {
    titulo,
    cuando: T.citaCuando(fechaLargaMayuscula(cita.fecha), cita.hora),
    servicio,
    mostrarDonde: !pasada && !cancelada,
    pago,
    notas,
    principal: boton(botones[0]),
    secundario: botones[1] ? boton(botones[1]) : null,
    terciario: botones[2] ? boton(botones[2]) : null,
    cancelar: cancelable ? boton('cancelar') : null,
  };
}
