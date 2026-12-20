/** Rejilla de un mes para el calendario propio (semanas de lunes a domingo, como en España). */
import { aIso } from './formatos';

/** Iniciales de la cabecera, de lunes a domingo. */
export const INICIALES_SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;
export const NOMBRES_SEMANA = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;

/** Semanas del mes: cada una con 7 huecos; null = día de otro mes. */
export function semanasDelMes(anio: number, mes0: number): (string | null)[][] {
  const primero = new Date(anio, mes0, 1);
  const diasEnMes = new Date(anio, mes0 + 1, 0).getDate();
  // getDay(): 0 = domingo → con el lunes primero, el domingo va al final.
  const huecosAntes = (primero.getDay() + 6) % 7;
  const celdas: (string | null)[] = Array.from({ length: huecosAntes }, () => null);
  for (let d = 1; d <= diasEnMes; d++) celdas.push(aIso(new Date(anio, mes0, d)));
  while (celdas.length % 7 !== 0) celdas.push(null);
  const semanas: (string | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7));
  return semanas;
}

/** Año y mes (0-11) de una fecha ISO. */
export function mesDe(iso: string): { anio: number; mes0: number } {
  return { anio: Number(iso.slice(0, 4)), mes0: Number(iso.slice(5, 7)) - 1 };
}

/** Compara meses: negativo si a es anterior a b. */
export function compararMes(a: { anio: number; mes0: number }, b: { anio: number; mes0: number }): number {
  return a.anio * 12 + a.mes0 - (b.anio * 12 + b.mes0);
}

export function sumarMeses(m: { anio: number; mes0: number }, n: number): { anio: number; mes0: number } {
  const total = m.anio * 12 + m.mes0 + n;
  return { anio: Math.floor(total / 12), mes0: ((total % 12) + 12) % 12 };
}
