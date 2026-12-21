/**
 * Formatos de cara al cliente (español de España). Equivale a util/Formatos.kt.
 *
 * Las fechas viajan como texto ISO «YYYY-MM-DD» (igual que en la API y en la base de datos)
 * y las horas como «H:mm» o «HH:mm». Para calcular se usan fechas LOCALES del móvil,
 * nunca medianoches en UTC, que en España cambiarían de día.
 */

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export const DOMINGO = 0;
export const SABADO = 6;

/**
 * Hora de cierre de cada día, en minutos desde medianoche (índice: 0 = domingo).
 * Lunes a miércoles, de 8:00 a 14:00 y de 17:00 a 20:00; jueves y viernes, de 8:00 a 14:00;
 * sábados, de 9:00 a 13:30; domingos, cerrado. Las horas libres de cada día las da el servidor:
 * esto solo decide desde qué día se puede elegir en el calendario.
 */
export const CIERRE_POR_DIA: readonly number[] = [0, 20 * 60, 20 * 60, 20 * 60, 14 * 60, 14 * 60, 13 * 60 + 30];

const dosCifras = (n: number) => String(n).padStart(2, '0');

/** Date local → «YYYY-MM-DD». */
export function aIso(fecha: Date): string {
  return `${fecha.getFullYear()}-${dosCifras(fecha.getMonth() + 1)}-${dosCifras(fecha.getDate())}`;
}

/** «YYYY-MM-DD» → Date local a medianoche, o null si no es una fecha válida. */
export function parsearFecha(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(anio, mes - 1, dia);
  // Rechaza fechas imposibles (31 de febrero se convertiría en marzo).
  if (fecha.getFullYear() !== anio || fecha.getMonth() !== mes - 1 || fecha.getDate() !== dia) return null;
  return fecha;
}

/** «9:00» o «09:00» → { hora, minuto }. */
export function parsearHora(hhmm: string): { hora: number; minuto: number } | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const hora = Number(m[1]);
  const minuto = Number(m[2]);
  if (hora > 23 || minuto > 59) return null;
  return { hora, minuto };
}

/** Fecha y hora de una cita como Date local, o null si faltan datos. */
export function inicioCita(fechaIso: string, hora: string): Date | null {
  const fecha = parsearFecha(fechaIso);
  const h = parsearHora(hora);
  if (!fecha || !h) return null;
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate(), h.hora, h.minuto);
}

export function hoyIso(ahora: Date = new Date()): string {
  return aIso(ahora);
}

export function sumarDias(iso: string, dias: number): string {
  const f = parsearFecha(iso);
  if (!f) return iso;
  return aIso(new Date(f.getFullYear(), f.getMonth(), f.getDate() + dias));
}

/** 0 = domingo … 6 = sábado. */
export function diaSemana(iso: string): number {
  return parsearFecha(iso)?.getDay() ?? -1;
}

/** «lunes 22 de diciembre» */
export function fechaLarga(iso: string): string {
  const f = parsearFecha(iso);
  if (!f) return iso;
  return `${DIAS[f.getDay()]} ${f.getDate()} de ${MESES[f.getMonth()]}`;
}

/** «Lunes 22 de diciembre» (encabezados y campos) */
export function fechaLargaMayuscula(iso: string): string {
  const texto = fechaLarga(iso);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** «lun 22 dic» */
export function fechaCorta(iso: string): string {
  const f = parsearFecha(iso);
  if (!f) return iso;
  return `${DIAS_CORTOS[f.getDay()]} ${f.getDate()} ${MESES_CORTOS[f.getMonth()]}`;
}

/** «diciembre de 2026» (cabecera del calendario) */
export function mesYAnio(anio: number, mes0: number): string {
  return `${MESES[mes0]} de ${anio}`;
}

export const NOMBRES_DIAS = DIAS;

/** «25 €» o «12,50 €» (sin decimales si es exacto). */
export function precio(euros: number): string {
  const centimos = Math.round(euros * 100);
  const enteros = Math.trunc(centimos / 100);
  const resto = Math.abs(centimos % 100);
  const miles = String(enteros).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return resto === 0 ? `${miles} €` : `${miles},${dosCifras(resto)} €`;
}

/** Teléfono tal como lo valida el servidor: 9 cifras, sin espacios ni prefijo +34. */
export function normalizarTelefono(texto: string): string {
  const digitos = texto.replace(/\D/g, '');
  if (digitos.length === 11 && digitos.startsWith('34')) return digitos.slice(2);
  if (digitos.length === 13 && digitos.startsWith('0034')) return digitos.slice(4);
  return digitos;
}

/**
 * Primer día en que aún se puede reservar: hoy, salvo que ya haya cerrado
 * (o sea domingo), en cuyo caso el siguiente día abierto.
 */
export function primerDiaReservable(ahora: Date = new Date()): string {
  let dia = aIso(ahora);
  // Ya cerrado hoy: el primer día es mañana.
  if (ahora.getHours() * 60 + ahora.getMinutes() >= CIERRE_POR_DIA[ahora.getDay()]) dia = sumarDias(dia, 1);
  while (diaSemana(dia) === DOMINGO) dia = sumarDias(dia, 1);
  return dia;
}
