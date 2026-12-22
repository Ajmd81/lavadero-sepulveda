import * as SQLite from 'expo-sqlite';

jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));

/** Base de datos falsa: como la real, leer las citas falla si la tabla aún no se ha creado. */
function baseFalsa() {
  let tabla = false;
  const espera = () => new Promise((r) => setTimeout(r, 5));
  return {
    getFirstAsync: jest.fn(async () => {
      await espera();
      return { user_version: 0 };
    }),
    execAsync: jest.fn(async (sql: string) => {
      await espera();
      if (sql.includes('CREATE TABLE')) tabla = true;
    }),
    getAllAsync: jest.fn(async () => {
      if (!tabla) throw new Error('no such table: citas');
      return [];
    }),
  };
}

function cargarModulo(base: ReturnType<typeof baseFalsa>) {
  let modulo!: typeof import('@/lib/db');
  jest.isolateModules(() => {
    const sqlite = jest.requireMock<typeof SQLite>('expo-sqlite');
    (sqlite.openDatabaseSync as jest.Mock).mockReturnValue(base);
    modulo = jest.requireActual<typeof import('@/lib/db')>('@/lib/db');
  });
  return modulo;
}

describe('primera apertura', () => {
  test('leer las citas antes de preparar la base espera a que exista la tabla', async () => {
    const { todasLasCitas, citasConsultables } = cargarModulo(baseFalsa());
    await expect(todasLasCitas()).resolves.toEqual([]);
    await expect(citasConsultables('2026-12-21')).resolves.toEqual([]);
  });

  test('varias llamadas a la vez crean el esquema una sola vez', async () => {
    const base = baseFalsa();
    const { prepararBaseDeDatos, todasLasCitas } = cargarModulo(base);
    await Promise.all([todasLasCitas(), prepararBaseDeDatos(), todasLasCitas()]);
    expect(base.execAsync.mock.calls.filter(([sql]) => sql.includes('CREATE TABLE'))).toHaveLength(1);
  });

  test('si preparar la base falla, se reintenta en la siguiente llamada', async () => {
    const base = baseFalsa();
    base.getFirstAsync.mockRejectedValueOnce(new Error('disco lleno'));
    const { todasLasCitas } = cargarModulo(base);
    await expect(todasLasCitas()).rejects.toThrow('disco lleno');
    await expect(todasLasCitas()).resolves.toEqual([]);
  });
});
