import { Text, type TextProps } from 'react-native';

import { tipo, useColores, type Colores, type RolTipo } from '@/theme';

type Props = TextProps & {
  /** Rol de la escala Material 3 (por defecto bodyLarge). */
  rol?: RolTipo;
  /** Color del tema (por defecto onSurface). */
  color?: keyof Colores;
};

/**
 * Texto con el rol tipográfico y el color del tema.
 * Respeta siempre el tamaño de letra del sistema: no se desactiva el escalado.
 */
export function Texto({ rol = 'bodyLarge', color = 'onSurface', style, ...props }: Props) {
  const c = useColores();
  return <Text {...props} style={[tipo[rol], { color: c[color] }, style]} />;
}
