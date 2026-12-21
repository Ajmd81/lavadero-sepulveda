/**
 * Validación del formulario de reserva (FragmentoNuevaCita.enviar): mismas reglas que el servidor (CitaDTO)
 * y en el mismo orden que en pantalla, para ir al primer error.
 */
import { T } from '@/textos/es';

export type CampoReserva = 'fecha' | 'hora' | 'marca' | 'modelo' | 'tipo' | 'nombre' | 'telefono' | 'email';

/** Orden en pantalla: día y hora, coche, datos. */
export const ORDEN_CAMPOS: readonly CampoReserva[] = [
  'fecha',
  'hora',
  'marca',
  'modelo',
  'tipo',
  'nombre',
  'telefono',
  'email',
];

export const PATRON_NOMBRE = /^[\p{L}\s'\-.]+$/u;
export const PATRON_TELEFONO = /^[6789]\d{8}$/;
export const PATRON_MODELO = /^[\p{L}\p{N}\s\-.]+$/u;
/** Equivale a android.util.Patterns.EMAIL_ADDRESS. */
export const PATRON_EMAIL =
  /^[a-zA-Z0-9+._%-]{1,256}@[a-zA-Z0-9][a-zA-Z0-9-]{0,64}(\.[a-zA-Z0-9][a-zA-Z0-9-]{0,25})+$/;

/** Longitudes máximas de los campos (las del servidor). */
export const LONGITUD = { nombre: 100, telefono: 16, email: 150, modelo: 100 } as const;

export interface ValoresReserva {
  fecha: string | null;
  hora: string | null;
  tipoElegido: boolean;
  marcaElegida: boolean;
  /** Marca y modelo juntos; vacío si falta elegir el modelo. */
  modelo: string;
  /** Ya recortados (trim) y, el teléfono, normalizado. */
  nombre: string;
  telefono: string;
  email: string;
}

export type ErroresReserva = Partial<Record<CampoReserva, string>>;

export function validarReserva(v: ValoresReserva): ErroresReserva {
  const e: ErroresReserva = {};
  if (!v.fecha) e.fecha = T.errorFechaVacia;
  // La hora solo se pide cuando ya hay día (sin día, el error está en «Día»).
  else if (!v.hora) e.hora = T.errorHoraVacia;

  if (!v.marcaElegida) e.marca = T.errorMarcaVacia;
  // El modelo solo se pide cuando ya hay marca.
  else if (!v.modelo) e.modelo = T.errorModeloVacio;
  else if (!PATRON_MODELO.test(v.modelo)) e.modelo = T.errorModeloFormato;

  if (!v.tipoElegido) e.tipo = T.errorTipoVacio;

  if (!v.nombre) e.nombre = T.errorNombreVacio;
  else if (v.nombre.length < 2) e.nombre = T.errorNombreCorto;
  else if (!PATRON_NOMBRE.test(v.nombre)) e.nombre = T.errorNombreFormato;

  if (!v.telefono) e.telefono = T.errorTelefonoVacio;
  else if (!PATRON_TELEFONO.test(v.telefono)) e.telefono = T.errorTelefonoFormato;

  if (v.email && !PATRON_EMAIL.test(v.email)) e.email = T.errorEmailFormato;
  return e;
}

/** El primer campo con error, en el orden de la pantalla. */
export function primerError(errores: ErroresReserva): CampoReserva | null {
  return ORDEN_CAMPOS.find((c) => errores[c]) ?? null;
}
