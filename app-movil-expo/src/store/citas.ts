/**
 * Citas guardadas en el móvil y lo que se hace con ellas (parte de CitaViewModel.kt):
 * anotar el Bizum, quitar de la lista y deshacer. Cada cambio vuelve a leer la base de datos,
 * así «Mis citas» y la hoja siempre muestran lo guardado.
 */
import { create } from 'zustand';

import { cancelarCita, sincronizarEstados, type Resultado } from '@/lib/api/repositorio';
import { borrarCita, citaPorId, EstadosCita, guardarCita, todasLasCitas, type Cita } from '@/lib/db';
import { mostrarAviso } from '@/store/avisos';

/** Sin tirar de la lista, como mucho una comprobación por minuto. */
const INTERVALO_SINCRONIZACION_MS = 60_000;
let ultimaSincronizacion = 0;

interface Estado {
  citas: Cita[];
  /** false hasta la primera lectura (para no enseñar «Aún no tienes citas» antes de tiempo). */
  cargadas: boolean;
  /** true mientras se pregunta al lavadero por el estado de las citas. */
  sincronizando: boolean;
  /** Solo las comprobaciones pedidas tirando de la lista enseñan el círculo de carga. */
  sincronizandoManual: boolean;
  cargar: () => Promise<void>;
  /**
   * Pregunta al lavadero el estado real de las citas próximas.
   * Sin manual, como mucho una vez por minuto y sin avisar si falla.
   * Devuelve false si no se pudo preguntar por falta de conexión.
   */
  sincronizar: (manual?: boolean) => Promise<boolean>;
  /** Anota solo en este móvil que el cliente ya hizo el Bizum. Devuelve la cita como estaba (para deshacer). */
  marcarPagoEnviado: (id: number) => Promise<Cita | null>;
  /** Quita la cita de «Mis citas» en este móvil (no la cancela en el lavadero). Devuelve la cita quitada. */
  quitar: (id: number) => Promise<Cita | null>;
  /** Vuelve a guardar la cita tal como estaba (deshacer «quitar» o «Bizum anotado»). */
  restaurar: (cita: Cita) => Promise<void>;
  /** Cancela la cita en el lavadero (con motivo y comentario) y la guarda como cancelada. */
  cancelar: (id: number, motivo: string, comentario: string) => Promise<Resultado<Cita>>;
}

export const useCitas = create<Estado>()((set, get) => ({
  citas: [],
  cargadas: false,
  sincronizando: false,
  sincronizandoManual: false,

  cargar: async () => {
    try {
      set({ citas: await todasLasCitas(), cargadas: true });
    } catch (e) {
      console.warn('No se pudieron leer las citas', e);
      set({ cargadas: true });
    }
  },

  sincronizar: async (manual = false) => {
    const ahora = Date.now();
    if (get().sincronizando) return true;
    if (!manual && ahora - ultimaSincronizacion < INTERVALO_SINCRONIZACION_MS) return true;
    ultimaSincronizacion = ahora;
    set({ sincronizando: true, sincronizandoManual: manual });
    try {
      const r = await sincronizarEstados();
      await get().cargar();
      if (!r.ok && manual) mostrarAviso(r.mensaje);
      return r.ok || !r.sinConexion;
    } finally {
      set({ sincronizando: false, sincronizandoManual: false });
    }
  },

  marcarPagoEnviado: async (id) => {
    const cita = await citaPorId(id);
    if (!cita) return null;
    await guardarCita({ ...cita, estado: EstadosCita.PAGO_ENVIADO });
    await get().cargar();
    return cita;
  },

  quitar: async (id) => {
    const cita = await citaPorId(id);
    if (!cita) return null;
    await borrarCita(id);
    await get().cargar();
    return cita;
  },

  restaurar: async (cita) => {
    await guardarCita(cita);
    await get().cargar();
  },

  cancelar: async (id, motivo, comentario) => {
    const cita = await citaPorId(id);
    if (!cita) return { ok: false, mensaje: '', sinConexion: false };
    const r = await cancelarCita(cita, motivo, comentario);
    await get().cargar();
    return r;
  },
}));
