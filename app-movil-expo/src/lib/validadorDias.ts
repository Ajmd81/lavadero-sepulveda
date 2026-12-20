/**
 * Qué días se pueden elegir en el calendario. Equivale a util/ValidadorDias.kt:
 * entre el primero y el último permitido, sin domingos ni días cerrados por el lavadero.
 * Trabaja con fechas ISO «YYYY-MM-DD», que se comparan bien como texto.
 */
import { DOMINGO, aIso, diaSemana, parsearFecha, primerDiaReservable, sumarDias } from './formatos';

/** El servidor admite reservas con hasta 60 días de antelación. */
export const DIAS_MAXIMOS = 60;

export interface RangoReservable {
  primero: string;
  ultimo: string;
  cerrados: ReadonlySet<string>;
}

export function esDiaValido(iso: string, rango: RangoReservable): boolean {
  if (!parsearFecha(iso)) return false;
  if (iso < rango.primero || iso > rango.ultimo) return false;
  if (diaSemana(iso) === DOMINGO) return false;
  return !rango.cerrados.has(iso);
}

/** Rango de hoy: del primer día reservable a hoy + 60 días, con los días cerrados del servidor. */
export function rangoReservable(cerrados: Iterable<string>, ahora: Date = new Date()): RangoReservable {
  const primero = primerDiaReservable(ahora);
  return { primero, ultimo: sumarDias(aIso(ahora), DIAS_MAXIMOS), cerrados: new Set(cerrados) };
}

/** Primer día válido a partir de [desde] (incluido), o null si no queda ninguno en el rango. */
export function primerDiaValido(rango: RangoReservable, desde: string = rango.primero): string | null {
  let dia = desde < rango.primero ? rango.primero : desde;
  while (dia <= rango.ultimo) {
    if (esDiaValido(dia, rango)) return dia;
    dia = sumarDias(dia, 1);
  }
  return null;
}
