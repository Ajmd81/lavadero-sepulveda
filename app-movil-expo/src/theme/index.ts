import { useColorScheme } from 'react-native';

import { claro, oscuro, type Colores } from './colores';

export { MONTSERRAT, tipo, type RolTipo } from './tipografia';
export type { Colores };

/** Espaciado en múltiplos de 4 (como los dp de la app Kotlin). */
export const espacio = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;

/** Ancho máximo del contenido en tableta y horizontal (AnchoMaximo.kt). */
export const ANCHO_MAXIMO = 600;

/** Altura mínima de cualquier cosa que se toque (48 dp en Material, 44 pt en iOS). */
export const TOQUE_MINIMO = 48;

/** Colores del modo del sistema (claro u oscuro). */
export function useColores(): Colores {
  return useColorScheme() === 'dark' ? oscuro : claro;
}
