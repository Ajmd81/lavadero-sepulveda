/**
 * Comprobación del estado con el lavadero (CitaRepository.sincronizarEstados): qué se guarda y qué no.
 */
import { SinRespuestaError } from '../api/cliente';
import { sincronizarEstados } from '../api/repositorio';
import * as db from '../db';

jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn().mockResolvedValue({ isConnected: true }) }));
jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));
jest.mock('../db', () => ({
  ...jest.requireActual('../db'),
  citasConsultables: jest.fn(),
  guardarCita: jest.fn().mockResolvedValue(1),
}));
const mockPeticion = jest.fn();
jest.mock('../api/cliente', () => ({
  ...jest.requireActual('../api/cliente'),
  peticion: (...args: unknown[]) => mockPeticion(...args),
}));

const respuesta = (status: number, cuerpo?: unknown) =>
  ({ ok: status >= 200 && status < 300, status, text: async () => (cuerpo ? JSON.stringify(cuerpo) : '') }) as Response;

const cita = (cambios: Partial<db.Cita> = {}): db.Cita => ({
  id: 1,
  fecha: '2099-01-10',
  hora: '10:00',
  nombreCliente: 'Ana',
  email: '',
  modeloCoche: 'Seat',
  telefono: '658527186',
  tipoLavado: 'LAVADO_COMPLETO_TURISMO',
  estado: 'PENDIENTE',
  remoteId: 5,
  publicId: 'uuid-1',
  creadaEn: 1,
  pagoRecibido: false,
  canceladaPorCliente: false,
  comprobadaEn: null,
  ...cambios,
});

beforeEach(() => jest.clearAllMocks());

test('guarda el estado del servidor y la hora de la comprobación', async () => {
  (db.citasConsultables as jest.Mock).mockResolvedValue([cita()]);
  mockPeticion.mockResolvedValue(respuesta(200, { estado: 'CONFIRMADA', pagoAdelantado: true }));
  const r = await sincronizarEstados();
  expect(r).toEqual({ ok: true, valor: 1 });
  expect(mockPeticion).toHaveBeenCalledWith('api/citas/publico/uuid-1');
  expect(db.guardarCita).toHaveBeenCalledWith(
    expect.objectContaining({ estado: 'CONFIRMADA', pagoRecibido: true, comprobadaEn: expect.any(Number) }),
  );
});

test('«Bizum anotado» se mantiene mientras el lavadero no lo registre', async () => {
  (db.citasConsultables as jest.Mock).mockResolvedValue([cita({ estado: 'PAGO_ENVIADO' })]);
  mockPeticion.mockResolvedValue(respuesta(200, { estado: 'PENDIENTE', pagoAdelantado: false }));
  await sincronizarEstados();
  expect(db.guardarCita).toHaveBeenCalledWith(expect.objectContaining({ estado: 'PAGO_ENVIADO' }));
});

test('servidor sin el servicio (401, como producción hoy) o cita no encontrada (404): se deja como está, sin error', async () => {
  (db.citasConsultables as jest.Mock).mockResolvedValue([cita(), cita({ id: 2, publicId: 'uuid-2' })]);
  mockPeticion.mockResolvedValueOnce(respuesta(401)).mockResolvedValueOnce(respuesta(404));
  expect(await sincronizarEstados()).toEqual({ ok: true, valor: 0 });
  expect(db.guardarCita).not.toHaveBeenCalled();
});

test('errores del servidor (500) en todas: avisa de que no se pudo comprobar', async () => {
  (db.citasConsultables as jest.Mock).mockResolvedValue([cita()]);
  mockPeticion.mockResolvedValue(respuesta(500));
  expect(await sincronizarEstados()).toMatchObject({ ok: false, sinConexion: false });
});

test('sin respuesta (red caída a mitad): para y lo trata como sin conexión', async () => {
  (db.citasConsultables as jest.Mock).mockResolvedValue([cita(), cita({ id: 2, publicId: 'uuid-2' })]);
  mockPeticion.mockRejectedValue(new SinRespuestaError('Network request failed'));
  expect(await sincronizarEstados()).toMatchObject({ ok: false, sinConexion: true });
  expect(mockPeticion).toHaveBeenCalledTimes(1);
});
