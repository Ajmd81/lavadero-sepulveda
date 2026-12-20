/**
 * Escala tipográfica Material 3 (tamaños en puntos, escalan con la letra del sistema).
 * Como en la app Kotlin: Montserrat Bold (la de los titulares de la web) en los títulos grandes
 * y encabezados de sección; el resto con la letra del sistema (Roboto en Android, SF en iOS).
 */
import type { TextStyle } from 'react-native';

/** Nombre con el que se carga en useFonts (src/app/_layout.tsx). */
export const MONTSERRAT = 'Montserrat-Bold';

type Estilo = Pick<TextStyle, 'fontSize' | 'lineHeight' | 'fontWeight' | 'fontFamily' | 'letterSpacing'>;

export const tipo = {
  headlineSmall: { fontFamily: MONTSERRAT, fontSize: 22, lineHeight: 30 },
  titleLarge: { fontFamily: MONTSERRAT, fontSize: 20, lineHeight: 28 },
  titleMedium: { fontSize: 16, lineHeight: 24, fontWeight: '500', letterSpacing: 0.15 },
  titleSmall: { fontSize: 14, lineHeight: 20, fontWeight: '500', letterSpacing: 0.1 },
  /** Encabezado de sección (formulario y lista): Montserrat, color primario. */
  seccion: { fontFamily: MONTSERRAT, fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  bodyLarge: { fontSize: 16, lineHeight: 24, letterSpacing: 0.5 },
  bodyMedium: { fontSize: 14, lineHeight: 20, letterSpacing: 0.25 },
  bodySmall: { fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
  labelLarge: { fontSize: 14, lineHeight: 20, fontWeight: '500', letterSpacing: 0.1 },
  labelMedium: { fontSize: 12, lineHeight: 16, fontWeight: '500', letterSpacing: 0.5 },
} satisfies Record<string, Estilo>;

export type RolTipo = keyof typeof tipo;
