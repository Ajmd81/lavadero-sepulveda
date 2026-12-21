import { Pressable, StyleSheet, View } from 'react-native';

import { Texto } from '@/components/Texto';
import type { FilaCita, TonoEstado } from '@/lib/filasCitas';
import { T } from '@/textos/es';
import { espacio, useColores, type Colores } from '@/theme';

const COLORES_TONO: Record<TonoEstado, [keyof Colores, keyof Colores]> = {
  accion: ['tertiaryContainer', 'onTertiaryContainer'],
  hecho: ['primaryContainer', 'onPrimaryContainer'],
  neutro: ['secondaryContainer', 'onSecondaryContainer'],
  alerta: ['errorContainer', 'onErrorContainer'],
};

/** Tarjeta de una cita en «Mis citas» (item_cita.xml). Al tocarla se abre el detalle. */
export function TarjetaCita({ fila, onPress }: { fila: FilaCita; onPress: () => void }) {
  const c = useColores();
  const [fondo, texto] = COLORES_TONO[fila.tono];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={fila.descripcion}
      accessibilityHint={T.accionVerDetalle}
      android_ripple={{ color: c.onSurface + '1F' }}
      style={({ pressed }) => [
        styles.tarjeta,
        { backgroundColor: c.surfaceContainerHighest },
        pressed && { backgroundColor: c.surfaceContainerHigh },
      ]}>
      <View style={styles.cabecera}>
        <Texto rol="titleMedium" style={styles.hora}>
          {fila.hora}
        </Texto>
        {fila.estado && (
          <View style={[styles.chip, { backgroundColor: c[fondo] }]}>
            <Texto rol="labelLarge" color={texto}>
              {fila.estado}
            </Texto>
          </View>
        )}
      </View>
      <Texto rol="bodyLarge" style={styles.lavado}>
        {fila.lavado}
      </Texto>
      <Texto rol="bodyMedium" color="onSurfaceVariant">
        {fila.cita.modeloCoche}
      </Texto>
      {fila.textoPago && (
        <Texto rol="labelLarge" color="tertiary" style={styles.pago}>
          {fila.textoPago}
        </Texto>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tarjeta: { borderRadius: 12, padding: espacio.l, marginBottom: espacio.s, overflow: 'hidden' },
  // Con letra grande, el chip baja debajo de la hora en vez de cortarse.
  cabecera: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espacio.s },
  hora: { flexGrow: 1, fontVariant: ['tabular-nums'] },
  chip: { borderRadius: 8, paddingHorizontal: espacio.m, paddingVertical: espacio.xs, minHeight: 32, justifyContent: 'center' },
  lavado: { marginTop: espacio.xs },
  pago: { marginTop: espacio.s },
});
