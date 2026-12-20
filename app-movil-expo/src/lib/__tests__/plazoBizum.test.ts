import { citaAntesDelPlazo, momento, plazoBizum } from '../plazoBizum';

/** Mismos casos que app-movil/.../PlazoBizumTest.kt */
const local = (a: number, mes: number, d: number, h: number, mi: number) => new Date(a, mes - 1, d, h, mi);

describe('plazoBizum', () => {
  test('cita lejana: plazo de 24 horas desde la reserva', () => {
    const reservada = local(2026, 12, 21, 18, 40);
    expect(plazoBizum('2026-12-28', '10:00', reservada.getTime())).toEqual(local(2026, 12, 22, 18, 40));
  });

  test('cita en menos de 24 horas: el plazo es la hora de la cita', () => {
    const reservada = local(2026, 12, 21, 9, 0);
    expect(plazoBizum('2026-12-21', '11:30', reservada.getTime())).toEqual(local(2026, 12, 21, 11, 30));
  });

  test('sin hora de reserva no hay plazo', () => {
    expect(plazoBizum('2026-12-28', '10:00', null)).toBeNull();
  });

  test('horas de una cifra («9:00») se entienden', () => {
    const reservada = local(2026, 12, 21, 18, 0);
    expect(plazoBizum('2026-12-22', '9:00', reservada.getTime())).toEqual(local(2026, 12, 22, 9, 0));
  });

  test('las 24 horas son de reloj aunque cambie la hora (29 de marzo de 2026, España)', () => {
    const reservada = local(2026, 3, 28, 10, 0);
    expect(plazoBizum('2026-04-10', '10:00', reservada.getTime())).toEqual(local(2026, 3, 29, 10, 0));
  });
});

describe('citaAntesDelPlazo', () => {
  test('antes de reservar: una cita cercana pide pagar antes de la cita', () => {
    const ahora = local(2026, 12, 21, 18, 0);
    expect(citaAntesDelPlazo('2026-12-22', '9:00', ahora)).toBe(true);
    expect(citaAntesDelPlazo('2026-12-23', '9:00', ahora)).toBe(false);
  });

  test('hora no válida: no se da por cercana', () => {
    expect(citaAntesDelPlazo('2026-12-22', 'mañana', local(2026, 12, 21, 18, 0))).toBe(false);
  });
});

describe('momento', () => {
  const hoy = '2026-12-21'; // lunes

  test('texto relativo en español', () => {
    expect(momento(local(2026, 12, 21, 9, 5), hoy)).toBe('hoy a las 9:05');
    expect(momento(local(2026, 12, 22, 13, 0), hoy)).toBe('mañana a las 13:00');
    expect(momento(local(2026, 12, 24, 10, 30), hoy)).toBe('el jueves 24 a las 10:30');
  });
});

describe('entorno de los tests', () => {
  test('corren en hora de España (jest.setup.ts), para que el caso del cambio de hora sea real', () => {
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(-120);
    expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(-60);
  });
});
