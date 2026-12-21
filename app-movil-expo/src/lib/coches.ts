/**
 * Marcas y modelos de coche (GET /api/vehicle/brands-models, el mismo catálogo que la web).
 * El servidor guarda cada modelo como se escribió: en minúsculas, a veces con la marca delante y a menudo
 * repetido («a3 sedan» y «a3-sedan»). Aquí se deja uno de cada, con un nombre presentable.
 */
import { LONGITUD } from './validacionReserva';

export interface ModeloCoche {
  /** Identificadores en el servidor; varios si el modelo está repetido. */
  ids: number[];
  nombre: string;
}

export interface MarcaCoche {
  nombre: string;
  modelos: ModeloCoche[];
}

/** Solo letras y cifras, sin tildes: para comparar «CR-V», «cr-v» y «crv». */
export function clave(texto: string): string {
  return texto
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** Siglas de tres letras que no se distinguen de una palabra («GLA» frente a «Kia»). */
const SIGLAS = new Set(
  'amg cla clk cls eqa eqb eqc eqe eqs gla glb glc gle glk gls slk evx ehs mpv suv xlv'.split(' '),
);

function palabraPresentable(p: string): string {
  // Ya viene con mayúsculas («DB12», «Continental»): no tocar.
  if (p !== p.toLowerCase()) return p;
  // Los «i» de BMW y Hyundai van en minúscula: i3, i30, ix20, iX.
  if (/^(i\d|ix\d\d)/.test(p)) return p;
  if (/^ix\d?$/.test(p)) return p.replace('ix', 'iX');
  if (p === 'fe') return 'Fe'; // Santa Fe
  if (p.length <= 2 || /\d/.test(p) || SIGLAS.has(p)) return p.toUpperCase();
  return p.charAt(0).toUpperCase() + p.slice(1);
}

/** «cupra-formentor» de Cupra → «Formentor»; «cx-5» → «CX-5». */
export function nombreModelo(marca: string, nombre: string): string {
  // «c-hr-/-c-hr»: dos veces lo mismo.
  let texto = nombre.split('/')[0].replace(/-&-/g, ' & ').replace(/^[\s-]+|[\s-]+$/g, '');
  const claveMarca = clave(marca);
  if (clave(texto).startsWith(claveMarca) && clave(texto) !== claveMarca) {
    // Quitar la marca del principio, aunque esté escrita con otros separadores.
    let i = 0;
    while (clave(texto.slice(0, i)) !== claveMarca) i++;
    texto = texto.slice(i).replace(/^[\s-]+/, '');
  }
  return texto.replace(/\s+/g, ' ').replace(/[^\s\-.]+/g, palabraPresentable);
}

/** Cuerpo del servidor → marcas con sus modelos, sin repetidos y en orden alfabético. */
export function crearCatalogo(remoto: Record<string, unknown>): MarcaCoche[] {
  const orden = (a: { nombre: string }, b: { nombre: string }) =>
    a.nombre.localeCompare(b.nombre, 'es', { numeric: true });
  const espacios = (s: string) => s.split(' ').length;

  return Object.entries(remoto)
    .map(([marca, lista]) => {
      const modelos = new Map<string, ModeloCoche>();
      for (const m of Array.isArray(lista) ? lista : []) {
        if (typeof m?.id !== 'number' || typeof m?.name !== 'string') continue;
        const nombre = nombreModelo(marca, m.name);
        if (!clave(nombre)) continue;
        const previo = modelos.get(clave(nombre));
        if (!previo) {
          modelos.set(clave(nombre), { ids: [m.id], nombre });
          continue;
        }
        previo.ids.push(m.id);
        // De las variantes, la mejor escrita: «A3 Sedan» antes que «A3-Sedan», «CR-V» antes que «CRV».
        const mejor =
          espacios(nombre) - espacios(previo.nombre) || nombre.length - previo.nombre.length;
        if (mejor > 0) previo.nombre = nombre;
      }
      return { nombre: marca, modelos: [...modelos.values()].sort(orden) };
    })
    .filter((m) => m.modelos.length > 0)
    .sort(orden);
}

/** «Seat Leon»: lo que se envía y se guarda, solo con los caracteres que admite el servidor. */
export function textoCoche(marca: string, modelo: string): string {
  return `${marca} ${modelo}`
    .replace(/[^\p{L}\p{N}\s\-.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, LONGITUD.modelo);
}

/** Busca en el catálogo el coche de una reserva anterior («Seat León»); null si no está tal cual. */
export function buscarCoche(
  catalogo: readonly MarcaCoche[],
  texto: string,
): { marca: MarcaCoche; modelo: ModeloCoche } | null {
  const buscado = clave(texto);
  for (const marca of catalogo) {
    if (!buscado.startsWith(clave(marca.nombre))) continue;
    const modelo = marca.modelos.find((m) => clave(marca.nombre + m.nombre) === buscado);
    if (modelo) return { marca, modelo };
  }
  return null;
}
