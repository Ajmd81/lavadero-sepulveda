/**
 * Cancelar una cita desde la app: qué se envía al lavadero y qué se guarda en el móvil.
 */
import { SinRespuestaError } from '../api/cliente';
import { cancelarCita } from '../api/repositorio';
import * as db from '../db';

jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn().mockResolvedValue({ isConnected: true }) }));
jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));
jest.mock('../db', () => ({
  ...jest.requireActual('../db'),
  guardarCita: jest.fn().mockResolvedValue(1),
}));
const mockPeticion = jest.fn();
jest.mock('../api/cliente', () => ({
  ...jest.requireActual('../api/cliente'),
  peticion: (...args: unknown[]) => mockPeticion(...args),
}));

const respuesta = (status: number, cuerpo?: unknown) =>
  ({ ok: status >= 200 && status < 300, status, text: async () => (cuerpo ? JSON.stringify(cuerpo) : '') }) as Response;

const cita: db.Cita = {
  id: 1,
  fecha: '2099-01-10',
  hora: '10:00',
  nombreCliente: 'Ana',
  email: '',
  modeloCoche: 'Seat',
  telefono: '658527186',
  tipoLavado: 'LAVADO_COMPLETO_TURISMO',
  estado: 'CONFIRMADA',
  remoteId: 5,
  publicId: 'uuid-1',
  creadaEn: 1,
  pagoRecibido: false,
  canceladaPorCliente: false,
  comprobadaEn: null,
};

beforeEach(() => jest.clearAllMocks());

test('envía el motivo y el comentario y la guarda como cancelada por el cliente', async () => {
  mockPeticion.mockResolvedValue(respuesta(200, { estado: 'CANCELADA', pagoAdelantado: false, canceladaPorCliente: true }));
  const r = await cancelarCita(cita, 'NO_PUEDO_IR', '  Me surge un viaje ');
  expect(mockPeticion).toHaveBeenCalledWith('api/citas/publico/uuid-1/cancelar', {
    method: 'POST',
    body: JSON.stringify({ motivo: 'NO_PUEDO_IR', comentario: 'Me surge un viaje' }),
  });
  expect(r.ok).toBe(true);
  expect(db.guardarCita).toHaveBeenCalledWith(
    expect.objectContaining({ estado: 'CANCELADA', canceladaPorCliente: true, comprobadaEn: expect.any(Number) }),
  );
});

test('fuera de plazo: enseña el mensaje del lavadero y no toca la cita guardada', async () => {
  mockPeticion.mockResolvedValue(
    respuesta(409, {
      codigo: 'CANCELACION_NO_PERMITIDA',
      mensaje: 'Solo se puede cancelar desde la app hasta 2 horas antes. Llámanos para cancelarla.',
    }),
  );
  const r = await cancelarCita(cita, 'NO_PUEDO_IR', '');
  expect(r).toEqual({
    ok: false,
    mensaje: 'Solo se puede cancelar desde la app hasta 2 horas antes. Llámanos para cancelarla.',
    sinConexion: false,
    codigo: 409,
  });
  expect(db.guardarCita).not.toHaveBeenCalled();
});

test('sin respuesta del servidor: avisa de que no se ha cancelado', async () => {
  mockPeticion.mockRejectedValue(new SinRespuestaError('timeout'));
  const r = await cancelarCita(cita, 'OTRO', 'x');
  expect(r.ok).toBe(false);
  expect(!r.ok && r.sinConexion).toBe(true);
  expect(!r.ok && r.mensaje).toContain('no se ha cancelado');
  expect(db.guardarCita).not.toHaveBeenCalled();
});

test('una cita que el lavadero no conoce (sin UUID) no se envía', async () => {
  const r = await cancelarCita({ ...cita, publicId: null }, 'OTRO', 'x');
  expect(r.ok).toBe(false);
  expect(mockPeticion).not.toHaveBeenCalled();
});
