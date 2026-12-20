import { useEffect } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Texto } from '@/components/Texto';
import { useAvisos } from '@/store/avisos';
import { ANCHO_MAXIMO, espacio, TOQUE_MINIMO, useColores } from '@/theme';

/** Con acción se deja más tiempo, para que dé tiempo a leerlo y pulsar «Deshacer». */
const DURACION_MS = 4000;
const DURACION_CON_ACCION_MS = 8000;

/**
 * Altura aproximada de la barra de pestañas de cada sistema, para quedar justo encima.
 * En Android sus etiquetas crecen con la letra del sistema (en iOS no: usan el visor de contenido grande).
 */
function altoPestanas(escalaLetra: number): number {
  return Platform.OS === 'ios' ? 56 : 80 + 16 * Math.max(0, escalaLetra - 1);
}

/** Aviso inferior (Snackbar). Se monta una vez en el layout raíz. */
export function AvisoInferior() {
  const c = useColores();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const aviso = useAvisos((s) => s.aviso);
  const cerrar = useAvisos((s) => s.cerrar);

  useEffect(() => {
    if (!aviso) return;
    // Lo lee el lector de pantalla aunque el foco esté en otra parte.
    AccessibilityInfo.announceForAccessibility(
      aviso.accion ? `${aviso.texto}. ${aviso.accion.texto} disponible.` : aviso.texto,
    );
    // Con el lector de pantalla activo, más tiempo: hay que llegar hasta el botón.
    let espera = aviso.accion ? DURACION_CON_ACCION_MS : DURACION_MS;
    let t: ReturnType<typeof setTimeout> | undefined;
    AccessibilityInfo.isScreenReaderEnabled().then((activo) => {
      if (activo) espera *= 2;
      t = setTimeout(() => cerrar(aviso.id), espera);
    });
    return () => clearTimeout(t);
  }, [aviso, cerrar]);

  if (!aviso) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.capa, { bottom: insets.bottom + altoPestanas(fontScale) + espacio.s }]}>
      <View style={[styles.aviso, { backgroundColor: c.onSurface }]} accessibilityLiveRegion="polite">
        <Texto rol="bodyMedium" style={[styles.texto, { color: c.surface }]}>
          {aviso.texto}
        </Texto>
        {aviso.accion && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              aviso.accion?.alPulsar();
              cerrar(aviso.id);
            }}
            hitSlop={4}
            style={({ pressed }) => [styles.accion, pressed && { opacity: 0.7 }]}>
            {/* inversePrimary de Material: el primario del tema contrario, legible sobre el fondo invertido. */}
            <Texto rol="labelLarge" style={{ color: c.primaryContainer }}>
              {aviso.accion.texto}
            </Texto>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  capa: { position: 'absolute', left: espacio.s, right: espacio.s, alignItems: 'center' },
  aviso: {
    width: '100%',
    maxWidth: ANCHO_MAXIMO,
    minHeight: TOQUE_MINIMO,
    borderRadius: 4,
    paddingLeft: espacio.l,
    paddingRight: espacio.s,
    paddingVertical: espacio.xs,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    columnGap: espacio.s,
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  texto: { flexGrow: 1, flexShrink: 1, flexBasis: 180, paddingVertical: espacio.s },
  accion: { minHeight: TOQUE_MINIMO, justifyContent: 'center', paddingHorizontal: espacio.m },
});
