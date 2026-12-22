import datos from './licencias.json';

export type PaqueteConLicencia = {
  nombre: string;
  version: string;
  /** Identificador SPDX o expresión, tal como lo declara el paquete (p. ej. «MIT» o «(MIT OR Apache-2.0)»). */
  licencia: string;
  /** Líneas de copyright de su archivo de licencia (puede no tener). */
  copyright: string[];
};

const textos: Record<string, string> = datos.textos;

/** Lo que pone el script cuando un paquete no declara licencia. */
export const SIN_LICENCIA = 'Sin indicar';

/** Bibliotecas que van con la app, por nombre. */
export function paquetesConLicencia(): PaqueteConLicencia[] {
  return datos.paquetes;
}

/** Identificadores SPDX sueltos de una expresión: «(MIT OR Apache-2.0)» → MIT, Apache-2.0. */
export function idsDeLicencia(expresion: string): string[] {
  return (expresion.match(/[A-Za-z0-9.+-]+/g) ?? []).filter((t) => t !== 'OR' && t !== 'AND' && t !== 'WITH');
}

/**
 * Texto completo de cada licencia que aparece, una vez, por orden alfabético.
 * Sin texto (null) las que no traía ningún paquete: se remite a spdx.org.
 */
export function textosDeLicencia(): { id: string; texto: string | null }[] {
  const ids = new Set(
    datos.paquetes.filter((p) => p.licencia !== SIN_LICENCIA).flatMap((p) => idsDeLicencia(p.licencia)),
  );
  return [...ids].sort((a, b) => a.localeCompare(b)).map((id) => ({ id, texto: textos[id] ?? null }));
}
