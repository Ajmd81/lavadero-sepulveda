import type { Cita } from '../db';
import { contenidoHoja, sePuedeCancelar } from '../hojaCita';

jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));

const hoy = '2026-12-21'; // lunes
/** El lunes 21 a las 19:00. */
const ahora = new Date(2026, 11, 21, 19, 0);

const cita = (cambios: Partial<Cita> = {}): Cita => ({
  id: 1,
  fecha: '2026-12-28',
  hora: '10:00',
  nombreCliente: 'Ana Pérez',
  email: 'ana@ejemplo.es',
  modeloCoche: 'Seat León',
  telefono: '658527186',
  tipoLavado: 'LAVADO_COMPLETO_TURISMO',
  estado: 'PENDIENTE',
  remoteId: 345,
  publicId: 'uuid',
  creadaEn: new Date(2026, 11, 21, 18, 40).getTime(),
  pagoRecibido: false,
  canceladaPorCliente: false,
  comprobadaEn: new Date(2026, 11, 21, 18, 40).getTime(),
  ...cambios,
});

describe('confirmación', () => {
  test('pendiente de Bizum: datos para copiar, plazo concreto y «Ya he hecho el Bizum» primero', () => {
    const h = contenidoHoja(cita(), 'confirmacion', 'Lavado Completo Turismo', 25, hoy);
    expect(h.titulo).toBe('¡Hora reservada!');
    expect(h.cuando).toBe('Lunes 28 de diciembre a las 10:00');
    expect(h.servicio).toBe('Lavado Completo Turismo · Seat León');
    expect(h.mostrarDonde).toBe(true);
    expect(h.pago).toEqual({
      explicacion:
        'Haz un Bizum del 50 % del servicio antes de mañana a las 18:40. Si no lo recibimos, la reserva podría cancelarse.',
      importe: '12,50 €',
      importeCopia: '12,50',
      numero: '658 527 186',
      numeroCopia: '658527186',
      concepto: 'Reserva 345',
    });
    expect(h.notas).toEqual(['Te hemos enviado la confirmación a ana@ejemplo.es.']);
    expect([h.principal.accion, h.secundario?.accion, h.terciario?.accion]).toEqual([
      'bizumHecho',
      'loHareLuego',
      'verMisCitas',
    ]);
  });

  test('cita en menos de 24 horas: el plazo es la hora de la cita', () => {
    const h = contenidoHoja(cita({ fecha: hoy, hora: '13:00' }), 'confirmacion', 'L', 25, hoy);
    expect(h.pago?.explicacion).toContain('antes de hoy a las 13:00');
  });

  test('ya confirmada (no hay Bizum que hacer): «Hecho» y «Ver mis citas»', () => {
    const h = contenidoHoja(cita({ estado: 'CONFIRMADA', email: '' }), 'confirmacion', 'L', 25, hoy);
    expect(h.titulo).toBe('¡Cita reservada!');
    expect(h.pago).toBeNull();
    expect(h.notas).toEqual([]);
    expect([h.principal.accion, h.secundario?.accion, h.terciario]).toEqual(['hecho', 'verMisCitas', null]);
  });

  test('sin precio conocido no se piden datos de Bizum que no se pueden dar', () => {
    expect(contenidoHoja(cita(), 'confirmacion', 'L', null, hoy).pago).toBeNull();
  });
});

describe('detalle', () => {
  test('Bizum anotado: lo explica y no vuelve a pedirlo', () => {
    const h = contenidoHoja(cita({ estado: 'PAGO_ENVIADO' }), 'detalle', 'Lavado Completo Turismo', 25, hoy, ahora);
    expect(h.titulo).toBe('Lavado Completo Turismo');
    expect(h.servicio).toBe('Seat León');
    expect(h.pago).toBeNull();
    expect(h.notas[0]).toContain('Has anotado que ya hiciste el Bizum');
    expect(h.notas[1]).toBe('Estado comprobado con el lavadero hoy a las 18:40.');
    expect(h.notas[2]).toBe('Para cambiar la cita, llámanos al 658 527 186.');
    expect([h.principal.accion, h.cancelar?.accion, h.terciario?.accion]).toEqual(['llamar', 'cancelar', 'quitar']);
  });

  test('con menos de 2 horas no se cancela desde la app: hay que llamar', () => {
    const h = contenidoHoja(cita({ fecha: hoy, hora: '20:30', estado: 'CONFIRMADA' }), 'detalle', 'L', 25, hoy, ahora);
    expect(h.cancelar).toBeNull();
    expect(h.notas).toContain('Para cancelar o cambiar la cita, llámanos al 658 527 186.');
  });

  test('cancelada por el propio cliente: lo dice y no hay botón de cancelar', () => {
    const h = contenidoHoja(cita({ estado: 'CANCELADA', canceladaPorCliente: true }), 'detalle', 'L', 25, hoy, ahora);
    expect(h.notas[0]).toBe('Cancelaste esta cita y la hora ha quedado libre.');
    expect(h.cancelar).toBeNull();
    expect(h.mostrarDonde).toBe(false);
  });

  test('la confirmación nunca enseña «Cancelar la cita»', () => {
    expect(contenidoHoja(cita(), 'confirmacion', 'L', 25, hoy, ahora).cancelar).toBeNull();
  });

  test('pendiente en detalle: Bizum, llamar y quitar', () => {
    const h = contenidoHoja(cita(), 'detalle', 'L', 25, hoy);
    expect([h.principal.accion, h.secundario?.accion, h.terciario?.accion]).toEqual(['bizumHecho', 'llamar', 'quitar']);
  });

  test('nunca comprobada: avisa de que el estado es el de cuando reservaste', () => {
    const h = contenidoHoja(cita({ comprobadaEn: null, estado: 'CONFIRMADA' }), 'detalle', 'L', 25, hoy);
    expect(h.notas).toContain('Este es el estado de cuando reservaste: aún no se ha podido comprobar con el lavadero.');
  });

  test('cancelada: sin «Dónde», con teléfono y sin «cancelar o cambiar»', () => {
    const h = contenidoHoja(cita({ estado: 'CANCELADA' }), 'detalle', 'L', 25, hoy, ahora);
    expect(h.mostrarDonde).toBe(false);
    expect(h.notas[0]).toContain('El lavadero ha cancelado esta cita');
    expect(h.notas.join(' ')).not.toContain('Para cancelar o cambiar');
  });

  test('pasada: «Reservar otra igual», sin Bizum, sin notas ni «Dónde»', () => {
    const h = contenidoHoja(cita({ fecha: '2026-12-01' }), 'detalle', 'L', 25, hoy);
    expect(h.pago).toBeNull();
    expect(h.notas).toEqual([]);
    expect(h.mostrarDonde).toBe(false);
    expect([h.principal.accion, h.secundario, h.terciario?.accion]).toEqual(['repetir', null, 'quitar']);
  });
});

describe('sePuedeCancelar', () => {
  test('hasta 2 horas antes justas, sí; un minuto después, no', () => {
    const c = cita({ fecha: '2026-12-21', hora: '21:00', estado: 'CONFIRMADA' });
    expect(sePuedeCancelar(c, new Date(2026, 11, 21, 19, 0))).toBe(true);
    expect(sePuedeCancelar(c, new Date(2026, 11, 21, 19, 1))).toBe(false);
  });

  test('a las 8:00 el límite es las 6:00 del mismo día', () => {
    const c = cita({ fecha: '2026-12-22', hora: '08:00' });
    expect(sePuedeCancelar(c, new Date(2026, 11, 22, 5, 59))).toBe(true);
    expect(sePuedeCancelar(c, new Date(2026, 11, 22, 6, 1))).toBe(false);
  });

  test('ni sin UUID del lavadero ni si ya está atendida o cancelada', () => {
    expect(sePuedeCancelar(cita({ publicId: null }), ahora)).toBe(false);
    for (const estado of ['CANCELADA', 'COMPLETADA', 'EN_PROCESO', 'NO_PRESENTADO']) {
      expect(sePuedeCancelar(cita({ estado }), ahora)).toBe(false);
    }
  });
});
