import { primerDiaReservable } from '../formatos';
import { esDiaValido, primerDiaValido, rangoReservable } from '../validadorDias';

const local = (a: number, mes: number, d: number, h: number, mi = 0) => new Date(a, mes - 1, d, h, mi);

describe('esDiaValido', () => {
  // Lunes 21 de diciembre de 2026, 10:00: rango del 21-12 al 19-02 (60 días).
  const rango = rangoReservable(['2026-12-24'], local(2026, 12, 21, 10));

  test('el rango va de hoy a hoy + 60 días', () => {
    expect(rango.primero).toBe('2026-12-21');
    expect(rango.ultimo).toBe('2027-02-19');
  });

  test('día laborable dentro del rango: válido', () => {
    expect(esDiaValido('2026-12-22', rango)).toBe(true);
    expect(esDiaValido('2026-12-26', rango)).toBe(true); // sábado
  });

  test('fuera del rango: no válido', () => {
    expect(esDiaValido('2026-12-20', rango)).toBe(false);
    expect(esDiaValido('2027-02-20', rango)).toBe(false);
  });

  test('domingo: no válido', () => {
    expect(esDiaValido('2026-12-27', rango)).toBe(false);
  });

  test('día cerrado por el lavadero: no válido', () => {
    expect(esDiaValido('2026-12-24', rango)).toBe(false);
  });

  test('texto que no es una fecha: no válido', () => {
    expect(esDiaValido('2026-02-30', rango)).toBe(false);
    expect(esDiaValido('', rango)).toBe(false);
  });

  test('primerDiaValido se salta domingos y cerrados', () => {
    expect(primerDiaValido(rango, '2026-12-24')).toBe('2026-12-25');
    expect(primerDiaValido(rango, '2026-12-27')).toBe('2026-12-28');
  });
});

describe('primerDiaReservable (cierre: L-X 20:00, J-V 14:00, S 13:30)', () => {
  test('lunes a miércoles se puede reservar hoy hasta las 20:00 (por la tarde también)', () => {
    expect(primerDiaReservable(local(2026, 12, 21, 15, 0))).toBe('2026-12-21');
    expect(primerDiaReservable(local(2026, 12, 23, 19, 59))).toBe('2026-12-23');
  });

  test('lunes a partir de las 20:00: mañana', () => {
    expect(primerDiaReservable(local(2026, 12, 21, 20, 0))).toBe('2026-12-22');
  });

  test('jueves y viernes cierran a las 14:00', () => {
    expect(primerDiaReservable(local(2026, 12, 24, 13, 59))).toBe('2026-12-24');
    expect(primerDiaReservable(local(2026, 12, 24, 14, 0))).toBe('2026-12-25');
    expect(primerDiaReservable(local(2026, 12, 25, 16, 0))).toBe('2026-12-26');
  });

  test('sábado a partir de las 13:30: el lunes (se salta el domingo)', () => {
    expect(primerDiaReservable(local(2026, 12, 26, 13, 29))).toBe('2026-12-26');
    expect(primerDiaReservable(local(2026, 12, 26, 13, 30))).toBe('2026-12-28');
  });

  test('domingo a cualquier hora: el lunes', () => {
    expect(primerDiaReservable(local(2026, 12, 27, 8, 0))).toBe('2026-12-28');
  });
});
