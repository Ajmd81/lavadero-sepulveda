import { normalizarTelefono } from '../formatos';
import { mensajeDeError } from '../api/repositorio';
import { primerError, validarReserva, type ValoresReserva } from '../validacionReserva';

jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));

const valida: ValoresReserva = {
  fecha: '2026-12-22',
  hora: '10:00',
  tipoElegido: true,
  marcaElegida: true,
  modelo: 'Seat León 1.6',
  nombre: "María José O'Neill-Peña",
  telefono: '658527186',
  email: '',
};

describe('validarReserva', () => {
  test('datos correctos: sin errores', () => {
    expect(validarReserva(valida)).toEqual({});
    expect(validarReserva({ ...valida, email: 'cliente@ejemplo.es' })).toEqual({});
  });

  test('sin día: pide el día, no la hora', () => {
    const e = validarReserva({ ...valida, fecha: null, hora: null });
    expect(e.fecha).toBe('Elige el día');
    expect(e.hora).toBeUndefined();
  });

  test('con día y sin hora: pide la hora', () => {
    expect(validarReserva({ ...valida, hora: null }).hora).toBe('Elige la hora');
  });

  test('nombre: vacío, de una letra y con símbolos', () => {
    expect(validarReserva({ ...valida, nombre: '' }).nombre).toBe('Escribe tu nombre');
    expect(validarReserva({ ...valida, nombre: 'A' }).nombre).toBe('Escribe tu nombre completo');
    expect(validarReserva({ ...valida, nombre: 'Ana_2' }).nombre).toBe('Usa solo letras, espacios, puntos o guiones');
  });

  test('teléfono: 9 cifras empezando por 6, 7, 8 o 9 (tras normalizar)', () => {
    expect(validarReserva({ ...valida, telefono: normalizarTelefono('+34 958 12 34 56') }).telefono).toBeUndefined();
    expect(validarReserva({ ...valida, telefono: '558527186' }).telefono).toBe(
      'Debe tener 9 cifras y empezar por 6, 7, 8 o 9',
    );
    expect(validarReserva({ ...valida, telefono: '' }).telefono).toBe('Escribe un teléfono de contacto');
  });

  test('sin marca pide la marca, no el modelo; con marca, el modelo', () => {
    const e = validarReserva({ ...valida, marcaElegida: false, modelo: '' });
    expect(e.marca).toBe('Elige la marca');
    expect(e.modelo).toBeUndefined();
    expect(validarReserva({ ...valida, modelo: '' }).modelo).toBe('Elige el modelo');
  });

  test('modelo con caracteres no permitidos', () => {
    expect(validarReserva({ ...valida, modelo: 'Seat/León' }).modelo).toBe(
      'Usa solo letras, números, espacios, puntos o guiones',
    );
  });

  test('email opcional, pero si se escribe tiene que parecer un email', () => {
    expect(validarReserva({ ...valida, email: 'cliente@' }).email).toBe('Este email no parece correcto');
  });

  test('primerError sigue el orden de la pantalla', () => {
    const e = validarReserva({ ...valida, tipoElegido: false, nombre: '', hora: null });
    expect(primerError(e)).toBe('hora');
    expect(primerError({})).toBeNull();
  });
});

describe('mensajeDeError (cuerpo de error del servidor)', () => {
  test('{"error": "..."} tal cual', () => {
    expect(mensajeDeError({ error: 'La fecha no es válida' })).toBe('La fecha no es válida');
  });

  test('validaciones: primer mensaje, sin el nombre del campo', () => {
    expect(mensajeDeError({ mensaje: 'telefono: El teléfono debe tener 9 cifras; nombre: Obligatorio' })).toBe(
      'El teléfono debe tener 9 cifras',
    );
  });

  test('sin mensaje utilizable: null', () => {
    expect(mensajeDeError(null)).toBeNull();
    expect(mensajeDeError({ codigo: 400 })).toBeNull();
  });
});
