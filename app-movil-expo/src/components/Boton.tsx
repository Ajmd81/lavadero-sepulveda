import { Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { Texto } from '@/components/Texto';
import { espacio, TOQUE_MINIMO, useColores } from '@/theme';

type Variante = 'relleno' | 'tonal' | 'contorno' | 'texto' | 'peligro';

type Props = Omit<PressableProps, 'children' | 'style'> & {
  texto: string;
  variante?: Variante;
  style?: StyleProp<ViewStyle>;
};

/**
 * Botón Material 3 (relleno, tonal, con contorno o de texto) y uno rojo para lo que no se deshace.
 * Altura mínima de 48 y el texto se parte en varias líneas si la letra es muy grande: nunca se corta.
 */
export function Boton({ texto, variante = 'relleno', disabled, style, ...props }: Props) {
  const c = useColores();
  const fondo = {
    relleno: c.cta,
    peligro: c.error,
    tonal: c.secondaryContainer,
    contorno: 'transparent',
    texto: 'transparent',
  }[variante];
  const color = (
    {
      relleno: 'onCta',
      peligro: 'onError',
      tonal: 'onSecondaryContainer',
      contorno: 'primary',
      texto: 'primary',
    } as const
  )[variante];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      android_ripple={{ color: c.onSurface + '1F', foreground: true }}
      style={({ pressed }) => [
        styles.boton,
        variante === 'texto' && styles.botonTexto,
        { backgroundColor: fondo },
        variante === 'contorno' && { borderWidth: 1, borderColor: c.outline },
        disabled && variante !== 'contorno' && variante !== 'texto' && { backgroundColor: c.onSurface + '1F' },
        pressed && styles.pulsado,
        style,
      ]}
      {...props}>
      <Texto rol="labelLarge" color={disabled ? 'onSurfaceVariant' : color} style={styles.texto}>
        {texto}
      </Texto>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: {
    minHeight: TOQUE_MINIMO,
    borderRadius: 24,
    paddingHorizontal: espacio.xl,
    paddingVertical: espacio.m,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  botonTexto: { paddingHorizontal: espacio.m },
  pulsado: { opacity: 0.88 },
  texto: { textAlign: 'center' },
});
