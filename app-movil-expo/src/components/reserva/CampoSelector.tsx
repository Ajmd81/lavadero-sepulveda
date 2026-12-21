import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { espacio, TOQUE_MINIMO, useColores } from '@/theme';

type Props = {
  etiqueta: string;
  /** Lo elegido; null = aún nada. */
  valor: string | null;
  ayuda?: string;
  error?: string | null;
  icono: Pick<ComponentProps<typeof Icono>, 'ios' | 'android'>;
  /** Qué hace al tocarlo, para el lector de pantalla (p. ej. «Elige el día»). */
  accion: string;
  onPress: () => void;
  disabled?: boolean;
};

/** Campo que no se escribe: se toca y abre una hoja para elegir (día, tipo de lavado). */
export function CampoSelector({ etiqueta, valor, ayuda, error, icono, accion, onPress, disabled }: Props) {
  const c = useColores();
  return (
    <View style={styles.campo}>
      <Texto rol="bodyMedium" color={error ? 'error' : 'onSurfaceVariant'} style={styles.etiqueta}>
        {etiqueta}
      </Texto>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${etiqueta}: ${valor ?? '—'}`}
        accessibilityHint={error ?? accion}
        accessibilityState={{ disabled: !!disabled }}
        android_ripple={{ color: c.onSurface + '1F' }}
        style={({ pressed }) => [
          styles.caja,
          {
            borderColor: error ? c.error : c.outline,
            borderWidth: error ? 2 : 1,
            paddingHorizontal: error ? espacio.l - 1 : espacio.l,
            backgroundColor: disabled ? c.onSurface + '0A' : pressed ? c.onSurface + '0F' : 'transparent',
          },
        ]}>
        <Texto rol="bodyLarge" color={valor ? (disabled ? 'onSurfaceVariant' : 'onSurface') : 'onSurfaceVariant'} style={styles.valor}>
          {valor ?? accion}
        </Texto>
        <Icono {...icono} color={error ? 'error' : 'onSurfaceVariant'} />
      </Pressable>
      {(error || ayuda) && (
        <Texto rol="bodySmall" color={error ? 'error' : 'onSurfaceVariant'} style={styles.ayuda}>
          {error ?? ayuda}
        </Texto>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  campo: { marginTop: espacio.l },
  etiqueta: { marginBottom: espacio.xs },
  caja: {
    minHeight: TOQUE_MINIMO + 8,
    borderRadius: 4,
    paddingVertical: espacio.m,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacio.m,
  },
  valor: { flex: 1 },
  ayuda: { marginTop: espacio.xs, marginHorizontal: espacio.l },
});
