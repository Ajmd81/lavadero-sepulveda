import { compararMes, mesDe, semanasDelMes, sumarMeses } from '../calendario';

describe('semanasDelMes', () => {
  test('diciembre de 2026 empieza en martes: un hueco antes del día 1', () => {
    const s = semanasDelMes(2026, 11);
    expect(s[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(s.every((semana) => semana.length === 7)).toBe(true);
    expect(s.flat().filter(Boolean)).toHaveLength(31);
  });

  test('un mes que empieza en domingo deja seis huecos antes (marzo de 2026)', () => {
    expect(semanasDelMes(2026, 2)[0].slice(0, 7)).toEqual([null, null, null, null, null, null, '2026-03-01']);
  });

  test('febrero de 2027 que empieza en lunes cabe en 4 semanas', () => {
    expect(semanasDelMes(2027, 1)).toHaveLength(4);
  });
});

describe('meses', () => {
  test('sumar y comparar meses cruzando el año', () => {
    expect(sumarMeses({ anio: 2026, mes0: 11 }, 1)).toEqual({ anio: 2027, mes0: 0 });
    expect(sumarMeses({ anio: 2027, mes0: 0 }, -1)).toEqual({ anio: 2026, mes0: 11 });
    expect(compararMes(mesDe('2026-12-21'), mesDe('2027-02-19'))).toBeLessThan(0);
  });
});
