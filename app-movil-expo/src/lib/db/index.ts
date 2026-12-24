/**
 * Citas guardadas en el móvil (equivale a Room: BaseDeDatosCita.kt, Cita.kt y CitaDao.kt).
 * Solo se guardan las citas que el servidor ha aceptado.
 */
import * as SQLite from 'expo-sqlite';

/** Estados de una cita tal como los guarda la app (los del servidor más uno propio). */
export const EstadosCita = {
  /** Recibida por el lavadero; falta el Bizum del 50 %. */
  PENDIENTE: 'PENDIENTE',
  CONFIRMADA: 'CONFIRMADA',
  EN_PROCESO: 'EN_PROCESO',
  COMPLETADA: 'COMPLETADA',
  NO_PRESENTADO: 'NO_PRESENTADO',
  CANCELADA: 'CANCELADA',
  /** Solo existe en este móvil: el cliente ha anotado que ya hizo el Bizum y el lavadero aún no lo ha registrado. */
  PAGO_ENVIADO: 'PAGO_ENVIADO',
} as const;

export interface Cita {
  id: number;
  /** ISO «YYYY-MM-DD». */
  fecha: string;
  /** «HH:mm». */
  hora: string;
  nombreCliente: string;
  email: string;
  modeloCoche: string;
  telefono: string;
  /** Código del tipo de lavado (nombre del enum en el servidor). */
  tipoLavado: string;
  estado: string;
  /** Id de la cita en el servidor; sirve para el concepto del Bizum. */
  remoteId: number | null;
  /** UUID público de la cita: con él se consulta su estado real. */
  publicId: string | null;
  /** Cuándo se reservó (epoch ms): de aquí sale el plazo del Bizum. */
  creadaEn: number | null;
  /** El lavadero ha registrado el Bizum (según el servidor). */
  pagoRecibido: boolean;
  /** Última vez que el estado se comprobó con el servidor (epoch ms); null = nunca. */
  comprobadaEn: number | null;
  /** La canceló el propio cliente desde la app (si no, la canceló el lavadero). */
  canceladaPorCliente: boolean;
}

export type CitaNueva = Omit<Cita, 'id'>;

/** Fila tal como sale de SQLite (los booleanos son 0/1). */
type Fila = Omit<Cita, 'pagoRecibido' | 'canceladaPorCliente'> & { pagoRecibido: number; canceladaPorCliente: number };

const VERSION = 2;

let instancia: SQLite.SQLiteDatabase | null = null;

function db(): SQLite.SQLiteDatabase {
  instancia ??= SQLite.openDatabaseSync('citas.db');
  return instancia;
}

let preparacion: Promise<void> | null = null;

/** Crea o actualiza el esquema, una sola vez aunque se llame varias. Si falla, la siguiente llamada lo reintenta. */
export function prepararBaseDeDatos(): Promise<void> {
  preparacion ??= actualizarEsquema().catch((e) => {
    preparacion = null;
    throw e;
  });
  return preparacion;
}

/**
 * Base de datos con el esquema ya creado. Al abrir la app por primera vez, la vigilancia de red
 * puede pedir las citas antes de que exista la tabla: aquí se espera a que esté.
 */
async function dbLista(): Promise<SQLite.SQLiteDatabase> {
  await prepararBaseDeDatos();
  return db();
}

async function actualizarEsquema(): Promise<void> {
  const base = db();
  const fila = await base.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = fila?.user_version ?? 0;
  if (version >= VERSION) return;
  if (version === 0) {
    // Mismo esquema que la versión 3 de Room. Índice único: no puede haber dos citas a la misma hora.
    await base.execAsync(`
      PRAGMA journal_mode = 'wal';
      CREATE TABLE IF NOT EXISTS citas (
        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
        fecha TEXT NOT NULL,
        hora TEXT NOT NULL,
        nombreCliente TEXT NOT NULL,
        email TEXT NOT NULL DEFAULT '',
        modeloCoche TEXT NOT NULL,
        telefono TEXT NOT NULL,
        tipoLavado TEXT NOT NULL,
        estado TEXT NOT NULL DEFAULT 'PENDIENTE',
        remoteId INTEGER,
        publicId TEXT,
        creadaEn INTEGER,
        pagoRecibido INTEGER NOT NULL DEFAULT 0,
        comprobadaEn INTEGER
      );
      CREATE UNIQUE INDEX IF NOT EXISTS index_citas_fecha_hora ON citas (fecha, hora);
    `);
    version = 1;
  }
  if (version === 1) {
    await base.execAsync('ALTER TABLE citas ADD COLUMN canceladaPorCliente INTEGER NOT NULL DEFAULT 0;');
    version = 2;
  }
  await base.execAsync(`PRAGMA user_version = ${version}`);
}

function aCita(fila: Fila): Cita {
  return { ...fila, pagoRecibido: fila.pagoRecibido === 1, canceladaPorCliente: fila.canceladaPorCliente === 1 };
}

/** Inserta o sustituye (misma fecha y hora, o mismo id). Devuelve el id local. */
export async function guardarCita(cita: CitaNueva | Cita): Promise<number> {
  const r = await (await dbLista()).runAsync(
    `INSERT OR REPLACE INTO citas
      (id, fecha, hora, nombreCliente, email, modeloCoche, telefono, tipoLavado, estado,
       remoteId, publicId, creadaEn, pagoRecibido, comprobadaEn, canceladaPorCliente)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'id' in cita ? cita.id : null,
      cita.fecha,
      cita.hora,
      cita.nombreCliente,
      cita.email,
      cita.modeloCoche,
      cita.telefono,
      cita.tipoLavado,
      cita.estado,
      cita.remoteId,
      cita.publicId,
      cita.creadaEn,
      cita.pagoRecibido ? 1 : 0,
      cita.comprobadaEn,
      cita.canceladaPorCliente ? 1 : 0,
    ],
  );
  return r.lastInsertRowId;
}

/** La última reserva hecha desde este móvil: sirve para rellenar el formulario. */
export async function ultimaCita(): Promise<Cita | null> {
  const fila = await (await dbLista()).getFirstAsync<Fila>('SELECT * FROM citas ORDER BY id DESC LIMIT 1');
  return fila ? aCita(fila) : null;
}

export async function citaPorId(id: number): Promise<Cita | null> {
  const fila = await (await dbLista()).getFirstAsync<Fila>('SELECT * FROM citas WHERE id = ?', [id]);
  return fila ? aCita(fila) : null;
}

/** Orden cronológico real (la fecha está en ISO). */
export async function todasLasCitas(): Promise<Cita[]> {
  const filas = await (await dbLista()).getAllAsync<Fila>('SELECT * FROM citas ORDER BY fecha ASC, hora ASC');
  return filas.map(aCita);
}

/** Citas que se pueden consultar en el servidor, desde una fecha (ISO) en adelante. */
export async function citasConsultables(desde: string): Promise<Cita[]> {
  const filas = await (await dbLista()).getAllAsync<Fila>(
    'SELECT * FROM citas WHERE publicId IS NOT NULL AND fecha >= ?',
    [desde],
  );
  return filas.map(aCita);
}

export async function borrarCita(id: number): Promise<void> {
  await (await dbLista()).runAsync('DELETE FROM citas WHERE id = ?', [id]);
}
