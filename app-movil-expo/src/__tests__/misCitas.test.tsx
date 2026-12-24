/**
 * «Mis citas» montada de verdad (base de datos y servidor simulados).
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import MisCitas from '@/app/(tabs)/mis-citas/index';
import * as repo from '@/lib/api/repositorio';
import type { Cita } from '@/lib/db';
import { useAvisos } from '@/store/avisos';
import { useCitas } from '@/store/citas';
import { useReserva } from '@/store/reserva';

const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => ({ push: mockPush, navigate: mockNavigate }),
    // En los tests la pantalla está siempre enfocada.
    useFocusEffect: (efecto: () => void) => useEffect(efecto, [efecto]),
  };
});
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn(), addEventListener: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));
jest.mock('@/lib/db', () => ({
  ...jest.requireActual('@/lib/db'),
  todasLasCitas: jest.fn(),
}));
jest.mock('@/lib/api/repositorio', () => ({ sincronizarEstados: jest.fn() }));

const db = jest.requireMock('@/lib/db') as { todasLasCitas: jest.Mock };

const cita = (id: number, fecha: string, cambios: Partial<Cita> = {}): Cita => ({
  id,
  fecha,
  hora: '10:00',
  nombreCliente: 'Ana',
  email: '',
  modeloCoche: 'Seat León',
  telefono: '658527186',
  tipoLavado: 'LAVADO_COMPLETO_TURISMO',
  estado: 'CONFIRMADA',
  remoteId: id,
  publicId: `u${id}`,
  creadaEn: new Date(2026, 11, 21, 8, 0).getTime(),
  pagoRecibido: true,
  canceladaPorCliente: false,
  comprobadaEn: null,
  ...cambios,
});

beforeAll(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 21, 9, 0), doNotFake: ['nextTick', 'setImmediate'] });
});
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  useAvisos.setState({ aviso: null });
  useCitas.setState({ citas: [], cargadas: true, sincronizando: false, sincronizandoManual: false });
  useReserva.setState({
    hayConexion: true,
    opciones: [{ valor: 'LAVADO_COMPLETO_TURISMO', nombre: 'Lavado Completo Turismo', precio: 25, descripcion: null }],
  });
  (repo.sincronizarEstados as jest.Mock).mockResolvedValue({ ok: true, valor: 0 });
});

test('sin citas: estado vacío con botón para reservar (y al entrar se comprueba el estado)', async () => {
  db.todasLasCitas.mockResolvedValue([]);
  await render(<MisCitas />);
  expect(repo.sincronizarEstados).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Aún no tienes citas')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Reservar una cita' }));
  expect(mockNavigate).toHaveBeenCalledWith('/reservar');
});

test('lista agrupada por día y, al tocar una cita, su detalle', async () => {
  const citas = [
    cita(1, '2026-12-21'),
    cita(2, '2026-12-28', { estado: 'PENDIENTE', pagoRecibido: false }),
    cita(3, '2026-12-01'),
  ];
  db.todasLasCitas.mockResolvedValue(citas);
  useCitas.setState({ citas });
  await render(<MisCitas />);
  expect(screen.getByText('Hoy')).toBeTruthy();
  expect(screen.getByText('Lunes 28 de diciembre')).toBeTruthy();
  expect(screen.getByText('Citas pasadas')).toBeTruthy();
  expect(screen.getByText('Confirmada')).toBeTruthy();
  expect(screen.getByText('Bizum de 12,50 € antes de mañana a las 8:00')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: /^10:00, Lavado Completo Turismo, Seat León, Confirmada/ }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/cita/[id]', params: { id: '1', modo: 'detalle' } });
});

test('tirar hacia abajo comprueba el estado aunque haga menos de un minuto, y avisa si falla', async () => {
  const citas = [cita(1, '2026-12-28')];
  db.todasLasCitas.mockResolvedValue(citas);
  useCitas.setState({ citas });
  await render(<MisCitas />);
  // Al entrar sí comprueba sola; al volver a entrar enseguida, ya no (como mucho una vez por minuto).
  const alEntrar = (repo.sincronizarEstados as jest.Mock).mock.calls.length;
  screen.unmount();
  await render(<MisCitas />);
  expect(repo.sincronizarEstados).toHaveBeenCalledTimes(alEntrar);

  (repo.sincronizarEstados as jest.Mock).mockResolvedValue({
    ok: false,
    mensaje: 'No se pudo comprobar el estado con el lavadero. Se muestra el último conocido.',
    sinConexion: true,
  });
  // El círculo de recarga es el primer hijo de la lista (RCTRefreshControl).
  const recarga = screen.getByTestId('lista-citas').children[0];
  if (typeof recarga === 'string') throw new Error('Sin control de recarga');
  await fireEvent(recarga, 'refresh');
  expect(repo.sincronizarEstados).toHaveBeenCalledTimes(alEntrar + 1);
  expect(useAvisos.getState().aviso?.texto).toBe(
    'No se pudo comprobar el estado con el lavadero. Se muestra el último conocido.',
  );
  // Sin red: aparece el aviso «Sin conexión» en Reservar.
  expect(useReserva.getState().hayConexion).toBe(false);
});
