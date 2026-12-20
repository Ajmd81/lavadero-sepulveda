import { fechaCorta, fechaLargaMayuscula, normalizarTelefono, precio } from '../formatos';

describe('formatos', () => {
  test('precio sin decimales si es exacto y con coma si no', () => {
    expect(precio(25)).toBe('25 €');
    expect(precio(12.5)).toBe('12,50 €');
    expect(precio(150)).toBe('150 €');
    expect(precio(1250)).toBe('1.250 €');
  });

  test('fechas en español', () => {
    expect(fechaLargaMayuscula('2026-12-21')).toBe('Lunes 21 de diciembre');
    expect(fechaCorta('2026-12-26')).toBe('sáb 26 dic');
  });

  test('teléfono: quita espacios y prefijo de España', () => {
    expect(normalizarTelefono('658 527 186')).toBe('658527186');
    expect(normalizarTelefono('+34 658527186')).toBe('658527186');
    expect(normalizarTelefono('0034658527186')).toBe('658527186');
  });
});
