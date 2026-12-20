/**
 * Aviso breve abajo con una acción opcional (el Snackbar de Material; iOS no tiene equivalente nativo).
 * Se muestra encima de las pestañas, también después de cerrar una hoja.
 */
import { create } from 'zustand';

export interface Aviso {
  id: number;
  texto: string;
  accion?: { texto: string; alPulsar: () => void };
}

interface Estado {
  aviso: Aviso | null;
  mostrar: (texto: string, accion?: Aviso['accion']) => void;
  cerrar: (id: number) => void;
}

let siguiente = 1;

export const useAvisos = create<Estado>()((set, get) => ({
  aviso: null,
  mostrar: (texto, accion) => set({ aviso: { id: siguiente++, texto, accion } }),
  // Solo cierra el aviso que se pidió cerrar (si ya hay otro, se queda).
  cerrar: (id) => {
    if (get().aviso?.id === id) set({ aviso: null });
  },
}));

export const mostrarAviso = (texto: string, accion?: Aviso['accion']) => useAvisos.getState().mostrar(texto, accion);
