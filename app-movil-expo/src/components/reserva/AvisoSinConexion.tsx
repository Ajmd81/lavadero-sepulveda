import { StyleSheet, View } from 'react-native';

import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { espacio, useColores } from '@/theme';

/**
 * Aviso de que no hay internet (en Kotlin, avisoSinConexion). No tapa la pantalla:
 * lo que ya está escrito o guardado en el móvil se sigue viendo.
 */
export function AvisoSinConexion({ mensaje, titulo }: { titulo: string; mensaje: string }) {
  const c = useColores();
  return (
    <View
      style={[styles.tarjeta, { backgroundColor: c.errorContainer }]}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite">
      <Icono ios="wifi.slash" android="wifi_off" color="onErrorContainer" />
      <View style={styles.textos}>
        <Texto rol="titleSmall" color="onErrorContainer">
          {titulo}
        </Texto>
        <Texto rol="bodyMedium" color="onErrorContainer">
          {mensaje}
        </Texto>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: {
    flexDirection: 'row',
    gap: espacio.m,
    padding: espacio.l,
    borderRadius: 12,
    marginBottom: espacio.l,
    alignItems: 'flex-start',
  },
  textos: { flex: 1, gap: 2 },
});
