/**
 * Hoja de la cita montada de verdad (base de datos simulada): Bizum, copiar, anotar y deshacer.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import HojaCita from '@/app/cita/[id]';
import * as db from '@/lib/db';
import { useAvisos } from '@/store/avisos';
import { useCitas } from '@/store/citas';
import { useReserva } from '@/store/reserva';

const mockBack = jest.fn();
const mockNavigate = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, navigate: mockNavigate, push: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn(), addEventListener: jest.fn() }));
jest.mock('@/lib/db', () => ({
  ...jest.requireActual('@/lib/db'),
  citaPorId: jest.fn(),
  guardarCita: jest.fn().mockResolvedValue(1),
  borrarCita: jest.fn().mockResolvedValue(undefined),
  todasLasCitas: jest.fn().mockResolvedValue([]),
}));
jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));

const cita: db.Cita = {
  id: 1,
  fecha: '2026-12-28',
  hora: '10:00',
  nombreCliente: 'Ana Pérez',
  email: '',
  modeloCoche: 'Seat León',
  telefono: '658527186',
  tipoLavado: 'LAVADO_COMPLETO_TURISMO',
  estado: 'PENDIENTE',
  remoteId: 345,
  publicId: 'uuid',
  creadaEn: new Date(2026, 11, 21, 18, 40).getTime(),
  pagoRecibido: false,
  canceladaPorCliente: false,
  comprobadaEn: null,
};

beforeAll(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 21, 19, 0), doNotFake: ['nextTick', 'setImmediate'] });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  (db.citaPorId as jest.Mock).mockResolvedValue(cita);
  useAvisos.setState({ aviso: null });
  useReserva.setState({
    opciones: [{ valor: 'LAVADO_COMPLETO_TURISMO', nombre: 'Lavado Completo Turismo', precio: 25, descripcion: null }],
  });
});

test('confirmación: datos del Bizum con plazo concreto y copiar el importe sin «€»', async () => {
  mockParams = { id: '1', modo: 'confirmacion' };
  await render(<HojaCita />);
  expect(await screen.findByText('¡Hora reservada!')).toBeTruthy();
  expect(screen.getByText('Lavado Completo Turismo · Seat León')).toBeTruthy();
  expect(screen.getByText(/antes de mañana a las 18:40/)).toBeTruthy();
  expect(screen.getByText('C/ Ingeniero Ruiz de Azua s/n, Local 8')).toBeTruthy();
  expect(screen.getByText('Reserva 345')).toBeTruthy();

  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Copiar importe' })));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith('12,50');
  expect(screen.getByText('Copiado')).toBeTruthy();

  // Botones en el orden de la app Kotlin (después de los tres de copiar y «Cómo llegar»).
  const nombres = ['Ya he hecho el Bizum', 'Lo haré luego', 'Ver mis citas'];
  const posiciones = nombres.map((n) => screen.getAllByRole('button').indexOf(screen.getByRole('button', { name: n })));
  expect(posiciones).toEqual([...posiciones].sort((a, b) => a - b));
});

test('«Ya he hecho el Bizum»: lo anota, cierra y ofrece deshacer (que restaura la cita como estaba)', async () => {
  mockParams = { id: '1', modo: 'confirmacion' };
  await render(<HojaCita />);
  await screen.findByText('¡Hora reservada!');
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Ya he hecho el Bizum' })));

  expect(db.guardarCita).toHaveBeenCalledWith({ ...cita, estado: 'PAGO_ENVIADO' });
  expect(mockBack).toHaveBeenCalled();
  const aviso = useAvisos.getState().aviso;
  expect(aviso?.texto).toBe('Bizum anotado. La cita pasará a «Confirmada» cuando el lavadero lo registre.');
  expect(aviso?.accion?.texto).toBe('Deshacer');

  await act(async () => aviso?.accion?.alPulsar());
  expect(db.guardarCita).toHaveBeenLastCalledWith(cita);
});

test('detalle: «Quitar de mi lista» borra solo en el móvil y se puede deshacer', async () => {
  mockParams = { id: '1', modo: 'detalle' };
  await render(<HojaCita />);
  expect(await screen.findByText('Lavado Completo Turismo')).toBeTruthy();
  expect(screen.getByText('Este es el estado de cuando reservaste: aún no se ha podido comprobar con el lavadero.')).toBeTruthy();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Quitar de mi lista' })));
  expect(db.borrarCita).toHaveBeenCalledWith(1);
  expect(useAvisos.getState().aviso?.texto).toBe('Cita quitada de tu lista. No se ha cancelado en el lavadero.');
  expect(useCitas.getState().cargadas).toBe(true);
});

test('«Ver mis citas» cierra la hoja y va a la pestaña', async () => {
  mockParams = { id: '1', modo: 'confirmacion' };
  await render(<HojaCita />);
  await screen.findByText('¡Hora reservada!');
  await fireEvent.press(screen.getByRole('button', { name: 'Ver mis citas' }));
  expect(mockBack).toHaveBeenCalled();
  expect(mockNavigate).toHaveBeenCalledWith('/mis-citas');
});
