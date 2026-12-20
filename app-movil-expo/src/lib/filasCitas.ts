/**
 * Filas de «Mis citas» (FragmentoListaCitas.construirFilas + CitasAdapter), sin interfaz:
 * próximas primero y agrupadas por día; las pasadas al final, la más reciente primero.
 */
import { nombreLavado, type OpcionLavado } from './catalogo';
import { EstadosCita, type Cita } from './db';
import { fechaCorta, fechaLargaMayuscula, hoyIso, precio as formatoPrecio, sumarDias } from './formatos';
import { momento, plazoBizum } from './plazoBizum';
import { T } from '@/textos/es';

/** Color del chip: ámbar solo cuando el cliente tiene algo que hacer; rojo si se ha cancelado. */
export type TonoEstado = 'accion' | 'hecho' | 'neutro' | 'alerta';

export interface FilaCita {
  cita: Cita;
  /** «10:00», o «sáb 26 dic · 10:00» en las pasadas. */
  hora: string;
  lavado: string;
  /** Texto del chip de estado; null si no se muestra (pasadas, o cuando ya lo dice la línea del Bizum). */
  estado: string | null;
  tono: TonoEstado;
  /** «Bizum de 12,50 € antes de…», solo si hay que pagar. */
  textoPago: string | null;
  /** Para el lector de pantalla: todo en una frase. */
  descripcion: string;
}

export interface SeccionCitas {
  titulo: string;
  data: FilaCita[];
}

export function textoEstado(estado: string): string {
  switch (estado) {
    case EstadosCita.PENDIENTE:
      return T.estadoPendiente;
    case EstadosCita.PAGO_ENVIADO:
      return T.estadoPagoEnviado;
    case EstadosCita.CONFIRMADA:
      return T.estadoConfirmada;
    case EstadosCita.EN_PROCESO:
      return T.estadoEnProceso;
    case EstadosCita.COMPLETADA:
      return T.estadoCompletada;
    case EstadosCita.NO_PRESENTADO:
      return T.estadoNoPresentado;
    case EstadosCita.CANCELADA:
      return T.estadoCancelada;
    default: {
      const t = estado.toLowerCase().replace(/_/g, ' ');
      return t.charAt(0).toUpperCase() + t.slice(1);
    }
  }
}

function fila(cita: Cita, pasada: boolean, opciones: readonly OpcionLavado[], hoy: string): FilaCita {
  const hora = pasada ? `${fechaCorta(cita.fecha)} · ${cita.hora}` : cita.hora;
  const lavado = nombreLavado(cita.tipoLavado, opciones);
  const faltaBizum =
    !pasada && cita.estado === EstadosCita.PENDIENTE && !cita.pagoRecibido && cita.remoteId != null;
  const precio = opciones.find((o) => o.valor === cita.tipoLavado)?.precio ?? null;

  let textoPago: string | null = null;
  if (faltaBizum && precio != null) {
    const deposito = formatoPrecio(precio / 2);
    const plazo = plazoBizum(cita.fecha, cita.hora, cita.creadaEn);
    textoPago = plazo ? T.itemPagoPendientePlazo(deposito, momento(plazo, hoy)) : T.itemPagoPendiente(deposito);
  }

  let tono: TonoEstado = 'neutro';
  if (faltaBizum) tono = 'accion';
  else if (cita.estado === EstadosCita.CANCELADA || cita.estado === EstadosCita.NO_PRESENTADO) tono = 'alerta';
  else if (cita.estado === EstadosCita.CONFIRMADA || cita.estado === EstadosCita.EN_PROCESO) tono = 'hecho';

  // Si falta el Bizum lo dice la línea ámbar; el chip repetiría lo mismo.
  const estado = pasada || textoPago ? null : textoEstado(cita.estado);

  return {
    cita,
    hora,
    lavado,
    estado,
    tono,
    textoPago,
    descripcion: [hora, lavado, cita.modeloCoche, estado, textoPago].filter(Boolean).join(', '),
  };
}

/** citas: en orden cronológico (como las devuelve la base de datos). */
export function seccionesCitas(
  citas: readonly Cita[],
  opciones: readonly OpcionLavado[],
  hoy: string = hoyIso(),
): SeccionCitas[] {
  const manana = sumarDias(hoy, 1);
  const ordenadas = [...citas].sort((a, b) =>
    a.fecha === b.fecha ? horaEnMinutos(a.hora) - horaEnMinutos(b.hora) : a.fecha < b.fecha ? -1 : 1,
  );
  const proximas = ordenadas.filter((c) => c.fecha >= hoy);
  const pasadas = ordenadas.filter((c) => c.fecha < hoy).reverse();

  const secciones: SeccionCitas[] = [];
  for (const cita of proximas) {
    const titulo =
      cita.fecha === hoy ? T.cabeceraHoy : cita.fecha === manana ? T.cabeceraManana : fechaLargaMayuscula(cita.fecha);
    const ultima = secciones[secciones.length - 1];
    if (ultima?.titulo === titulo) ultima.data.push(fila(cita, false, opciones, hoy));
    else secciones.push({ titulo, data: [fila(cita, false, opciones, hoy)] });
  }
  if (pasadas.length > 0) {
    secciones.push({ titulo: T.cabeceraPasadas, data: pasadas.map((c) => fila(c, true, opciones, hoy)) });
  }
  return secciones;
}

/** «9:00» y «10:00» se ordenan por la hora, no como texto. */
function horaEnMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}
