/**
 * Tipos de lavado. Equivale a database/TipoLavado.kt (catálogo de respaldo, idéntico al del servidor)
 * y a la descripción de cada servicio de CitaRepository.kt (textos de la web).
 */
import { precio } from './formatos';
import { T } from '@/textos/es';

export interface OpcionLavado {
  /** Código del enum en el servidor (lo que se envía). */
  valor: string;
  nombre: string;
  precio: number;
  /** Qué incluye, en una línea. */
  descripcion: string | null;
}

/** Solo se usa si no se puede descargar el catálogo de /api/enums/tipos-lavado. */
const RESPALDO: readonly [string, string, number][] = [
  ['LAVADO_COMPLETO_TURISMO', 'Lavado Completo Turismo', 28],
  ['LAVADO_INTERIOR_TURISMO', 'Lavado Interior Turismo', 19],
  ['LAVADO_EXTERIOR_TURISMO', 'Lavado Exterior Turismo', 15],
  ['LAVADO_COMPLETO_RANCHERA', 'Lavado Completo Turismo Ranchera', 29],
  ['LAVADO_INTERIOR_RANCHERA', 'Lavado Interior Turismo Ranchera', 20],
  ['LAVADO_EXTERIOR_RANCHERA', 'Lavado Exterior Turismo Ranchera', 15],
  ['LAVADO_COMPLETO_MONOVOLUMEN', 'Lavado Completo Monovolumen/Todoterreno Pequeño', 33],
  ['LAVADO_INTERIOR_MONOVOLUMEN', 'Lavado Interior Monovolumen/Todoterreno Pequeño', 22],
  ['LAVADO_EXTERIOR_MONOVOLUMEN', 'Lavado Exterior Monovolumen/Todoterreno Pequeño', 17],
  ['LAVADO_COMPLETO_TODOTERRENO', 'Lavado Completo Todoterreno Grande', 38],
  ['LAVADO_INTERIOR_TODOTERRENO', 'Lavado Interior Todoterreno Grande', 24],
  ['LAVADO_EXTERIOR_TODOTERRENO', 'Lavado Exterior Todoterreno Grande', 20],
  ['LAVADO_COMPLETO_FURGONETA_PEQUEÑA', 'Lavado Completo Furgoneta Pequeña', 33],
  ['LAVADO_INTERIOR_FURGONETA_PEQUEÑA', 'Lavado Interior Furgoneta Pequeña', 22],
  ['LAVADO_EXTERIOR_FURGONETA_PEQUEÑA', 'Lavado Exterior Furgoneta Pequeña', 17],
  ['LAVADO_COMPLETO_FURGONETA_GRANDE', 'Lavado Completo Furgoneta Grande', 38],
  ['LAVADO_INTERIOR_FURGONETA_GRANDE', 'Lavado Interior Furgoneta Grande', 27],
  ['LAVADO_EXTERIOR_FURGONETA_GRANDE', 'Lavado Exterior Furgoneta Grande', 22],
  ['TRATAMIENTO_OZONO', 'Tratamiento de Ozono', 20],
  ['ENCERADO', 'Encerado de Vehículo a Mano', 30],
  ['TAPICERIA_SIN_DESMONTAR', 'Limpieza de tapicería sin desmontar asientos', 120],
  ['TAPICERIA_DESMONTANDO', 'Limpieza de tapicería desmontando asientos', 170],
];

/** Qué incluye cada servicio (mismos textos que la web). */
export function descripcionLavado(valor: string): string | null {
  if (valor.startsWith('LAVADO_COMPLETO')) return T.descLavadoCompleto;
  if (valor.startsWith('LAVADO_EXTERIOR')) return T.descLavadoExterior;
  if (valor.startsWith('LAVADO_INTERIOR')) return T.descLavadoInterior;
  if (valor === 'TRATAMIENTO_OZONO') return T.descOzono;
  if (valor === 'ENCERADO') return T.descEncerado;
  if (valor.startsWith('TAPICERIA')) return T.descTapiceria;
  return null;
}

/** Lavados que sirven para el coche elegido: los de su tamaño y los que valen para cualquiera. */
export function lavadosDelCoche(opciones: readonly OpcionLavado[], valores: readonly string[]) {
  const suyos = opciones.filter((o) => valores.includes(o.valor));
  const esDelCoche = (o: OpcionLavado) => o.valor.startsWith('LAVADO_');
  return { propios: suyos.filter(esDelCoche), generales: suyos.filter((o) => !esDelCoche(o)) };
}

export function catalogoRespaldo(): OpcionLavado[] {
  return RESPALDO.map(([valor, nombre, p]) => ({ valor, nombre, precio: p, descripcion: descripcionLavado(valor) }));
}

/** «Nombre · 25 €» (texto del campo y del resumen). */
export function etiquetaLavado(opcion: OpcionLavado): string {
  return T.opcionLavado(opcion.nombre, precio(opcion.precio));
}

/** Nombre legible de un código, aunque no esté en el catálogo («LAVADO_X» → «Lavado x»). */
export function nombreLavado(valor: string, opciones: readonly OpcionLavado[]): string {
  const opcion = opciones.find((o) => o.valor === valor);
  if (opcion) return opcion.nombre;
  const texto = valor.replace(/_/g, ' ').toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
