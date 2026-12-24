import type { Cita } from '../db';
import { seccionesCitas, textoEstado } from '../filasCitas';

jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));

const hoy = '2026-12-21'; // lunes
const opciones = [{ valor: 'LAVADO_COMPLETO_TURISMO', nombre: 'Lavado Completo Turismo', precio: 25, descripcion: null }];

let siguienteId = 1;
const cita = (fecha: string, hora: string, cambios: Partial<Cita> = {}): Cita => ({
  id: siguienteId++,
  fecha,
  hora,
  nombreCliente: 'Ana',
  email: '',
  modeloCoche: 'Seat León',
  telefono: '658527186',
  tipoLavado: 'LAVADO_COMPLETO_TURISMO',
  estado: 'CONFIRMADA',
  remoteId: 10,
  publicId: 'u',
  creadaEn: new Date(2026, 11, 21, 8, 0).getTime(),
  pagoRecibido: true,
  canceladaPorCliente: false,
  comprobadaEn: null,
  ...cambios,
});

test('agrupa en Hoy, Mañana, fechas y Citas pasadas (la pasada más reciente primero)', () => {
  const s = seccionesCitas(
    [
      cita('2026-12-01', '10:00'),
      cita('2026-12-15', '9:00'),
      cita('2026-12-21', '12:00'),
      cita('2026-12-21', '9:00'),
      cita('2026-12-22', '10:00'),
      cita('2026-12-28', '10:00'),
    ],
    opciones,
    hoy,
  );
  expect(s.map((x) => x.titulo)).toEqual(['Hoy', 'Mañana', 'Lunes 28 de diciembre', 'Citas pasadas']);
  // «9:00» va antes que «12:00» aunque como texto fuera al revés.
  expect(s[0].data.map((f) => f.hora)).toEqual(['9:00', '12:00']);
  expect(s[3].data.map((f) => f.hora)).toEqual(['mar 15 dic · 9:00', 'mar 1 dic · 10:00']);
  // Las pasadas no llevan chip: su estado guardado ya no dice nada útil.
  expect(s[3].data.every((f) => f.estado === null)).toBe(true);
});

test('falta el Bizum: línea ámbar con importe y plazo, sin chip que lo repita', () => {
  const [seccion] = seccionesCitas(
    [cita('2026-12-28', '10:00', { estado: 'PENDIENTE', pagoRecibido: false })],
    opciones,
    hoy,
  );
  const f = seccion.data[0];
  expect(f.textoPago).toBe('Bizum de 12,50 € antes de mañana a las 8:00');
  expect(f.estado).toBeNull();
  expect(f.tono).toBe('accion');
  expect(f.descripcion).toBe('10:00, Lavado Completo Turismo, Seat León, Bizum de 12,50 € antes de mañana a las 8:00');
});

test('tonos del chip según el estado', () => {
  const tono = (estado: string) => seccionesCitas([cita('2026-12-28', '10:00', { estado })], opciones, hoy)[0].data[0];
  expect(tono('CONFIRMADA')).toMatchObject({ tono: 'hecho', estado: 'Confirmada' });
  expect(tono('CANCELADA')).toMatchObject({ tono: 'alerta', estado: 'Cancelada' });
  expect(tono('PAGO_ENVIADO')).toMatchObject({ tono: 'neutro', estado: 'Bizum anotado' });
});

test('estado desconocido: se muestra legible', () => {
  expect(textoEstado('EN_REVISION')).toBe('En revision');
});

test('sin citas: sin secciones', () => {
  expect(seccionesCitas([], opciones, hoy)).toEqual([]);
});
