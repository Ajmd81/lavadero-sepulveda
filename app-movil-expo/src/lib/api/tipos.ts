/** Cuerpos de la API (equivale a api/Models.kt y TipoLavadoRemoto.kt). */

/** POST /api/citas (envío) y su respuesta. */
export interface CitaRemota {
  id?: number | null;
  /** UUID público (solo en la respuesta): permite consultar el estado después. */
  publicId?: string | null;
  fecha: string;
  hora: string;
  nombre: string;
  email: string;
  telefono: string;
  modeloVehiculo: string;
  tipoLavado: string;
  estado?: string;
}

/** GET /api/enums/tipos-lavado */
export interface TipoLavadoRemoto {
  valor: string;
  descripcion: string;
  precio: number;
}

/** GET /api/citas/publico/{publicId}: estado y pago, sin datos personales. */
export interface EstadoCitaRemoto {
  estado?: string | null;
  pagoAdelantado?: boolean | null;
  /** La canceló el propio cliente desde la app. */
  canceladaPorCliente?: boolean | null;
}
