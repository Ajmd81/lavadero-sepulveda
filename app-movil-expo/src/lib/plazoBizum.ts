/**
 * Plazo del Bizum del 50 %. Equivale a Formatos.plazoBizum / citaAntesDelPlazo / momento (Kotlin).
 *
 * Regla: 24 horas desde que se reserva, pero nunca después de la hora de la cita.
 * Las 24 horas son de reloj de pared (como LocalDateTime.plusHours en el servidor),
 * así que un cambio de hora no adelanta ni retrasa el plazo.
 */
import { aIso, hoyIso, inicioCita, sumarDias, NOMBRES_DIAS } from './formatos';

export const HORAS_PLAZO_BIZUM = 24;

/** Suma horas de reloj de pared a una fecha local. */
function sumarHorasReloj(fecha: Date, horas: number): Date {
  return new Date(
    fecha.getFullYear(),
    fecha.getMonth(),
    fecha.getDate(),
    fecha.getHours() + horas,
    fecha.getMinutes(),
    fecha.getSeconds(),
    fecha.getMilliseconds(),
  );
}

/**
 * Hasta cuándo hay que hacer el Bizum. null si falta la hora de la reserva
 * (citas antiguas) o la fecha/hora de la cita no se entienden.
 */
export function plazoBizum(fechaIso: string, hora: string, creadaEn: number | null | undefined): Date | null {
  const cita = inicioCita(fechaIso, hora);
  if (!cita || creadaEn == null) return null;
  const limite = sumarHorasReloj(new Date(creadaEn), HORAS_PLAZO_BIZUM);
  return cita.getTime() < limite.getTime() ? cita : limite;
}

/** Antes de reservar: true si la cita empieza antes de 24 horas (el plazo es «antes de la cita»). */
export function citaAntesDelPlazo(fechaIso: string, hora: string, ahora: Date = new Date()): boolean {
  const inicio = inicioCita(fechaIso, hora);
  if (!inicio) return false;
  return inicio.getTime() < sumarHorasReloj(ahora, HORAS_PLAZO_BIZUM).getTime();
}

/** «hoy a las 10:30», «mañana a las 9:15», «el lunes 22 a las 9:15». */
export function momento(cuando: Date, hoy: string = hoyIso()): string {
  const hora = `${cuando.getHours()}:${String(cuando.getMinutes()).padStart(2, '0')}`;
  const dia = aIso(cuando);
  let texto: string;
  if (dia === hoy) texto = 'hoy';
  else if (dia === sumarDias(hoy, 1)) texto = 'mañana';
  else texto = `el ${NOMBRES_DIAS[cuando.getDay()]} ${cuando.getDate()}`;
  return `${texto} a las ${hora}`;
}
