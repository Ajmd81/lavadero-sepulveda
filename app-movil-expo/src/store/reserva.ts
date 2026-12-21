/**
 * Estado compartido por las pantallas (equivale a CitaViewModel.kt): catálogo, selección del formulario,
 * horas libres del día, envío de la reserva y conexión. Vive mientras la app está abierta.
 */
import { create } from 'zustand';

import * as repo from '@/lib/api/repositorio';
import type { OpcionLavado } from '@/lib/catalogo';
import { buscarCoche, type MarcaCoche, type ModeloCoche } from '@/lib/coches';
import { ultimaCita, type Cita } from '@/lib/db';
import { useCitas } from '@/store/citas';
import { hoyIso, sumarDias } from '@/lib/formatos';
import { DIAS_MAXIMOS } from '@/lib/validadorDias';

export type EstadoHoras =
  | { tipo: 'sinFecha' }
  | { tipo: 'cargando' }
  | { tipo: 'disponibles'; horas: string[] }
  | { tipo: 'sinHuecos' }
  | { tipo: 'error'; mensaje: string };

/** Lista de marcas y modelos. */
export type EstadoCoches = 'cargando' | 'lista' | 'error';

/** Lavados del modelo elegido (códigos). */
export type EstadoLavados =
  | { tipo: 'sinCoche' }
  | { tipo: 'cargando' }
  | { tipo: 'disponibles'; valores: string[] }
  | { tipo: 'error' };

export type EstadoReserva =
  | { tipo: 'inactivo' }
  | { tipo: 'enviando' }
  | { tipo: 'reservada'; cita: Cita; opcion: OpcionLavado | null }
  /** codigo: 409 = la hora ya está ocupada; 429 = demasiados intentos. */
  | { tipo: 'fallida'; mensaje: string; sinConexion: boolean; codigo?: number };

/** Datos del cliente para rellenar el formulario (el coche va aparte: marca y modelo). */
export interface DatosCliente {
  nombre: string;
  telefono: string;
  email: string;
  /** false = solo rellena los campos vacíos (al abrir); true = sustituye («Reservar otra igual»). */
  sobrescribir: boolean;
}

interface Estado {
  opciones: OpcionLavado[];
  /** true si el catálogo es el de la app porque el del lavadero no respondió. */
  catalogoLocal: boolean;
  diasCerrados: string[];
  marcas: MarcaCoche[];
  estadoCoches: EstadoCoches;
  marca: MarcaCoche | null;
  modelo: ModeloCoche | null;
  estadoLavados: EstadoLavados;
  /** Coche de una reserva anterior, por buscar cuando lleguen las marcas. */
  cochePendiente: string | null;
  tipo: OpcionLavado | null;
  fecha: string | null;
  hora: string | null;
  estadoHoras: EstadoHoras;
  estadoReserva: EstadoReserva;
  hayConexion: boolean;
  /** Evento: datos para rellenar el formulario; la pantalla llama a rellenoAplicado al usarlos. */
  rellenar: DatosCliente | null;
  /** Tipo de lavado pendiente de elegir cuando llegue el catálogo (tras «Reservar otra igual»). */
  tipoPendiente: string | null;

  iniciar: () => void;
  cargarCatalogos: () => void;
  cargarCoches: () => void;
  elegirMarca: (marca: MarcaCoche) => void;
  elegirModelo: (modelo: ModeloCoche) => void;
  /** Elige el coche de una reserva anterior («Seat León»), si está en la lista. */
  ponerCoche: (texto: string) => void;
  cargarLavados: () => void;
  ponerConexion: (hay: boolean) => void;
  alVolverLaRed: () => void;
  elegirTipo: (opcion: OpcionLavado) => void;
  elegirFecha: (fecha: string) => void;
  elegirHora: (hora: string) => void;
  cargarHoras: () => void;
  /** Envía la reserva y devuelve el estado final (reservada o fallida); inactivo si no se pudo empezar. */
  reservar: (datos: { nombre: string; telefono: string; email: string; modelo: string }) => Promise<EstadoReserva>;
  resultadoMostrado: () => void;
  limpiarSeleccion: () => void;
  rellenoAplicado: () => void;
  repetir: (cita: Cita) => void;
}

/** Para descartar respuestas de horas de un día que ya no está elegido. */
let peticionHoras = 0;
/** Lo mismo con los lavados de un coche que ya no está elegido. */
let peticionLavados = 0;
let iniciado = false;

export const useReserva = create<Estado>()((set, get) => ({
  opciones: [],
  catalogoLocal: false,
  diasCerrados: [],
  marcas: [],
  estadoCoches: 'cargando',
  marca: null,
  modelo: null,
  estadoLavados: { tipo: 'sinCoche' },
  cochePendiente: null,
  tipo: null,
  fecha: null,
  hora: null,
  estadoHoras: { tipo: 'sinFecha' },
  estadoReserva: { tipo: 'inactivo' },
  hayConexion: true,
  rellenar: null,
  tipoPendiente: null,

  /** Una vez al arrancar: catálogos y datos de la última reserva. */
  iniciar: () => {
    if (iniciado) return;
    iniciado = true;
    get().cargarCatalogos();
    get().cargarCoches();
    ultimaCita()
      .then((c) => {
        if (c) {
          set({
            rellenar: {
              nombre: c.nombreCliente,
              telefono: c.telefono,
              email: c.email,
              sobrescribir: false,
            },
          });
          // Sin pisar lo que ya se haya elegido.
          if (!get().marca) get().ponerCoche(c.modeloCoche);
        }
      })
      .catch((e) => console.warn('No se pudo leer la última cita', e));
  },

  cargarCatalogos: () => {
    repo.tiposLavado().then((catalogo) => {
      // Mantener la elección con los datos (precio) del catálogo nuevo.
      const valor = get().tipoPendiente ?? get().tipo?.valor;
      const lavados = get().estadoLavados;
      const sirve = lavados.tipo !== 'disponibles' || lavados.valores.includes(valor ?? '');
      const elegido = valor && sirve ? catalogo.opciones.find((o) => o.valor === valor) : undefined;
      set({
        opciones: catalogo.opciones,
        catalogoLocal: catalogo.local,
        ...(elegido ? { tipo: elegido, tipoPendiente: null } : {}),
      });
    });
    const hoy = hoyIso();
    repo.diasCerrados(hoy, sumarDias(hoy, DIAS_MAXIMOS)).then((dias) => set({ diasCerrados: dias }));
  },

  cargarCoches: () => {
    set({ estadoCoches: 'cargando' });
    repo.marcasCoche().then((r) => {
      if (!r.ok) {
        set({ estadoCoches: 'error' });
        return;
      }
      set({ marcas: r.valor, estadoCoches: 'lista' });
      const pendiente = get().cochePendiente;
      if (pendiente) get().ponerCoche(pendiente);
    });
  },

  elegirMarca: (marca) => {
    if (marca.nombre === get().marca?.nombre) return;
    peticionLavados++;
    set({ marca, modelo: null, cochePendiente: null, estadoLavados: { tipo: 'sinCoche' } });
  },

  elegirModelo: (modelo) => {
    set({ modelo, cochePendiente: null });
    get().cargarLavados();
  },

  ponerCoche: (texto) => {
    if (get().estadoCoches !== 'lista') {
      set({ cochePendiente: texto });
      return;
    }
    const coche = buscarCoche(get().marcas, texto);
    set({ marca: coche?.marca ?? null, modelo: coche?.modelo ?? null, cochePendiente: null });
    get().cargarLavados();
  },

  /** Pide al servidor los lavados del modelo elegido y quita el lavado que ya no le sirva. */
  cargarLavados: () => {
    const esta = ++peticionLavados;
    const modelo = get().modelo;
    if (!modelo) {
      set({ estadoLavados: { tipo: 'sinCoche' } });
      return;
    }
    set({ estadoLavados: { tipo: 'cargando' } });
    repo.lavadosDeModelo(modelo.ids).then((r) => {
      if (esta !== peticionLavados) return;
      if (!r.ok) {
        set({ estadoLavados: { tipo: 'error' } });
        return;
      }
      const { tipo, tipoPendiente } = get();
      set({
        estadoLavados: { tipo: 'disponibles', valores: r.valor },
        tipo: tipo && r.valor.includes(tipo.valor) ? tipo : null,
        tipoPendiente: tipoPendiente && r.valor.includes(tipoPendiente) ? tipoPendiente : null,
      });
    });
  },

  ponerConexion: (hay) => {
    if (hay && !get().hayConexion) get().alVolverLaRed();
    else set({ hayConexion: hay });
  },

  /** Quita el aviso «Sin conexión» en cuanto vuelve la red y recarga lo que falló. */
  alVolverLaRed: () => {
    set({ hayConexion: true });
    const { catalogoLocal, opciones, estadoHoras } = get();
    if (catalogoLocal || opciones.length === 0) get().cargarCatalogos();
    if (estadoHoras.tipo === 'error') get().cargarHoras();
    if (get().estadoCoches === 'error') get().cargarCoches();
    if (get().estadoLavados.tipo === 'error') get().cargarLavados();
    useCitas.getState().sincronizar();
  },

  elegirTipo: (opcion) => set({ tipo: opcion, tipoPendiente: null }),

  elegirFecha: (fecha) => {
    if (fecha === get().fecha) return;
    set({ fecha, hora: null });
    get().cargarHoras();
  },

  elegirHora: (hora) => set({ hora }),

  /** Pide al servidor las horas libres del día elegido. */
  cargarHoras: () => {
    const fecha = get().fecha;
    if (!fecha) return;
    const esta = ++peticionHoras;
    set({ estadoHoras: { tipo: 'cargando' } });
    repo.horasLibres(fecha).then((r) => {
      if (esta !== peticionHoras || get().fecha !== fecha) return;
      if (r.ok) {
        const horas = r.valor;
        // Si la hora elegida ya no está libre, quitarla.
        const hora = get().hora;
        set({
          estadoHoras: horas.length === 0 ? { tipo: 'sinHuecos' } : { tipo: 'disponibles', horas },
          hora: hora && horas.includes(hora) ? hora : null,
        });
      } else {
        set({ estadoHoras: { tipo: 'error', mensaje: r.mensaje }, hora: null });
        if (r.sinConexion) set({ hayConexion: false });
      }
    });
  },

  reservar: ({ nombre, telefono, email, modelo }) => {
    const { fecha, hora, tipo, estadoReserva } = get();
    if (!fecha || !hora || !tipo || estadoReserva.tipo === 'enviando') return Promise.resolve(estadoReserva);
    set({ estadoReserva: { tipo: 'enviando' } });
    return repo
      .reservar({
        fecha,
        hora,
        nombreCliente: nombre,
        email,
        modeloCoche: modelo,
        telefono,
        tipoLavado: tipo.valor,
      })
      .then((r) => {
        if (r.ok) {
          const reservada: EstadoReserva = { tipo: 'reservada', cita: r.valor, opcion: tipo };
          set({ hayConexion: true, estadoReserva: reservada });
          return reservada;
        }
        const fallida: EstadoReserva = {
          tipo: 'fallida',
          mensaje: r.mensaje,
          sinConexion: r.sinConexion,
          codigo: r.codigo,
        };
        set({
          estadoReserva: fallida,
          ...(r.sinConexion ? { hayConexion: false } : {}),
          // Esa hora ya no está libre.
          ...(r.codigo === 409 ? { hora: null } : {}),
        });
        // Si la hora se ha ocupado mientras tanto, refrescar la lista de horas.
        get().cargarHoras();
        return fallida;
      });
  },

  resultadoMostrado: () => set({ estadoReserva: { tipo: 'inactivo' } }),

  /** Tras reservar: vaciar la elección (lavado, día y hora). Los datos del cliente se quedan. */
  limpiarSeleccion: () => {
    peticionHoras++;
    set({ tipo: null, fecha: null, hora: null, estadoHoras: { tipo: 'sinFecha' } });
  },

  rellenoAplicado: () => set({ rellenar: null }),

  /** «Reservar otra igual»: mismos datos, coche y lavado; día y hora por elegir. */
  repetir: (cita) => {
    const opcion = get().opciones.find((o) => o.valor === cita.tipoLavado);
    set({
      ...(opcion ? { tipo: opcion } : { tipoPendiente: cita.tipoLavado }),
      rellenar: {
        nombre: cita.nombreCliente,
        telefono: cita.telefono,
        email: cita.email,
        sobrescribir: true,
      },
    });
    get().ponerCoche(cita.modeloCoche);
  },
}));
