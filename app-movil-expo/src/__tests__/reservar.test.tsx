/**
 * Pantalla Reservar montada de verdad (sin servidor): validación, horas, resumen y envío.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import Reservar from '@/app/(tabs)/reservar/index';
import * as repo from '@/lib/api/repositorio';
import { useReserva } from '@/store/reserva';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn(), addEventListener: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));
jest.mock('@/lib/api/repositorio', () => ({
  reservar: jest.fn(),
  horasLibres: jest.fn(),
  tiposLavado: jest.fn(),
  diasCerrados: jest.fn(),
}));

const completo = { valor: 'LAVADO_COMPLETO_TURISMO', nombre: 'Lavado Completo Turismo', precio: 25, descripcion: null };
const inicial = useReserva.getState();

beforeEach(() => {
  jest.clearAllMocks();
  useReserva.setState(inicial, true);
  useReserva.setState({ opciones: [completo] });
});

/** Lunes 21-12-2026 a las 9:00: el 22 está a menos de 24 horas para una cita a las 8:00. */
beforeAll(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 21, 9, 0), doNotFake: ['nextTick', 'setImmediate'] });
});
afterAll(() => jest.useRealTimers());

async function elegirDiaYHora(fecha: string, horas: string[], hora: string) {
  (repo.horasLibres as jest.Mock).mockResolvedValue({ ok: true, valor: horas });
  await act(async () => useReserva.getState().elegirFecha(fecha));
  await fireEvent.press(screen.getByRole('radio', { name: hora }));
}

test('sin datos: marca el primer error (Día) y no envía', async () => {
  await render(<Reservar />);
  await fireEvent.press(screen.getByRole('button', { name: 'Reservar cita' }));
  // Texto del campo vacío y, debajo, el error.
  expect(screen.getAllByText('Elige el día')).toHaveLength(2);
  expect(screen.getByText('Escribe la marca y el modelo')).toBeTruthy();
  expect(screen.getByText('Escribe tu nombre')).toBeTruthy();
  expect(repo.reservar).not.toHaveBeenCalled();
});

test('horas en dos tramos y el resumen dice cuánto y hasta cuándo pagar', async () => {
  await render(<Reservar />);
  await elegirDiaYHora('2026-12-28', ['9:00', '11:30', '12:00', '13:30'], '11:30');
  expect(screen.getByText('Por la mañana')).toBeTruthy();
  expect(screen.getByText('A mediodía')).toBeTruthy();
  await act(async () => useReserva.getState().elegirTipo(completo));
  expect(screen.getByText('Lunes 28 de diciembre a las 11:30')).toBeTruthy();
  expect(screen.getByText('Para confirmarla pagarás 12,50 € por Bizum en las 24 horas siguientes.')).toBeTruthy();
});

test('si el servidor ofrece horas de tarde, van en «Por la tarde» (no en «A mediodía»)', async () => {
  await render(<Reservar />);
  await elegirDiaYHora('2026-12-28', ['10:00', '12:00', '13:00', '17:00', '18:00'], '17:00');
  expect(screen.getByText('Por la tarde')).toBeTruthy();
  expect(screen.getByText('A mediodía')).toBeTruthy();
  expect(screen.getAllByRole('radio')).toHaveLength(5);
});

test('cita a menos de 24 horas: el Bizum, antes de la cita', async () => {
  await render(<Reservar />);
  await elegirDiaYHora('2026-12-22', ['8:00'], '8:00');
  await act(async () => useReserva.getState().elegirTipo(completo));
  expect(screen.getByText('Para confirmarla pagarás 12,50 € por Bizum antes de la hora de la cita.')).toBeTruthy();
});

test('sin huecos ese día lo dice como error', async () => {
  (repo.horasLibres as jest.Mock).mockResolvedValue({ ok: true, valor: [] });
  await render(<Reservar />);
  await act(async () => useReserva.getState().elegirFecha('2026-12-28'));
  expect(screen.getByText('No quedan horas libres ese día. Prueba con otro.')).toBeTruthy();
});

async function rellenarTodo() {
  await elegirDiaYHora('2026-12-28', ['10:00'], '10:00');
  await act(async () => useReserva.getState().elegirTipo(completo));
  await fireEvent.changeText(screen.getByLabelText('Marca y modelo'), 'Seat León');
  await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Ana Pérez');
  await fireEvent.changeText(screen.getByLabelText('Teléfono'), '658 52 71 86');
}

test('datos correctos: envía con el teléfono normalizado y abre la confirmación', async () => {
  (repo.reservar as jest.Mock).mockResolvedValue({ ok: true, valor: { id: 7 } });
  await render(<Reservar />);
  await rellenarTodo();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Reservar cita' })));
  expect(repo.reservar).toHaveBeenCalledWith({
    fecha: '2026-12-28',
    hora: '10:00',
    nombreCliente: 'Ana Pérez',
    email: '',
    modeloCoche: 'Seat León',
    telefono: '658527186',
    tipoLavado: 'LAVADO_COMPLETO_TURISMO',
  });
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/cita/[id]', params: { id: '7', modo: 'confirmacion' } });
  // La elección se vacía; los datos del cliente se quedan.
  expect(useReserva.getState().fecha).toBeNull();
  expect(screen.getByLabelText('Tu nombre').props.value).toBe('Ana Pérez');
});

test('hora ocupada (409): diálogo con «Elegir otra hora» y recarga las horas', async () => {
  const alerta = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  (repo.reservar as jest.Mock).mockResolvedValue({
    ok: false,
    mensaje: 'Alguien acaba de reservar esa hora. Elige otra.',
    sinConexion: false,
    codigo: 409,
  });
  await render(<Reservar />);
  await rellenarTodo();
  await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Reservar cita' })));
  expect(alerta).toHaveBeenCalledWith(
    'No se ha reservado',
    'Alguien acaba de reservar esa hora. Elige otra.',
    [expect.objectContaining({ text: 'Llamar al lavadero' }), expect.objectContaining({ text: 'Elegir otra hora' })],
    { cancelable: true },
  );
  expect(useReserva.getState().hora).toBeNull();
  expect(repo.horasLibres).toHaveBeenCalledTimes(2);
});

test('sin conexión: aviso arriba sin tapar el formulario', async () => {
  useReserva.setState({ hayConexion: false });
  await render(<Reservar />);
  expect(screen.getByText('Necesitas conexión a internet para reservar. Tus datos siguen aquí.')).toBeTruthy();
  expect(screen.getByLabelText('Tu nombre')).toBeTruthy();
});

test('rellena con los datos de la última reserva sin pisar lo escrito', async () => {
  await render(<Reservar />);
  await fireEvent.changeText(screen.getByLabelText('Tu nombre'), 'Escrito a mano');
  await act(async () =>
    useReserva.setState({
      rellenar: { nombre: 'Ana', telefono: '658527186', email: 'a@b.es', modelo: 'Seat', sobrescribir: false },
    }),
  );
  expect(screen.getByLabelText('Tu nombre').props.value).toBe('Escrito a mano');
  expect(screen.getByLabelText('Teléfono').props.value).toBe('658527186');
  expect(useReserva.getState().rellenar).toBeNull();
});
