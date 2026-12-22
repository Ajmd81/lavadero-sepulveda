import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { NEGOCIO, T } from '@/textos/es';
import { ANCHO_MAXIMO, espacio, TOQUE_MINIMO, useColores } from '@/theme';

/**
 * Hoja «Información legal»: aviso legal y política de privacidad (las de la web, que valen también
 * para la app) y las licencias de las bibliotecas de código abierto.
 */
export default function Informacion() {
  const router = useRouter();
  const c = useColores();
  const version = Constants.expoConfig?.version;

  return (
    <ScrollView style={{ backgroundColor: c.surfaceContainerLow }} contentContainerStyle={styles.contenido}>
      <View style={styles.columna}>
        <Texto rol="titleLarge" accessibilityRole="header" style={styles.margen}>
          {T.tituloInfoLegal}
        </Texto>
        <Texto rol="bodyMedium" color="onSurfaceVariant" style={[styles.margen, styles.ayuda]}>
          {T.infoSinRastreo}
        </Texto>

        <View style={styles.lista}>
          <Fila
            titulo={T.infoAvisoLegal}
            ayuda={T.infoAvisoLegalAyuda}
            externo
            onPress={() => WebBrowser.openBrowserAsync(NEGOCIO.urlAvisoLegal)}
          />
          <Fila
            titulo={T.infoPrivacidad}
            ayuda={T.infoPrivacidadAyuda}
            externo
            onPress={() => WebBrowser.openBrowserAsync(NEGOCIO.urlPrivacidad)}
          />
          <Fila
            titulo={T.infoLicencias}
            ayuda={T.infoLicenciasAyuda}
            onPress={() => router.push('/licencias')}
          />
        </View>

        {version && (
          <Texto rol="bodySmall" color="onSurfaceVariant" style={[styles.margen, styles.version]}>
            {T.appName} · {T.infoVersion(version)}
          </Texto>
        )}
      </View>
    </ScrollView>
  );
}

type PropsFila = { titulo: string; ayuda: string; externo?: boolean; onPress: () => void };

function Fila({ titulo, ayuda, externo = false, onPress }: PropsFila) {
  const c = useColores();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={externo ? 'link' : 'button'}
      accessibilityLabel={`${titulo}. ${ayuda}`}
      accessibilityHint={externo ? T.accionAbrirWeb : undefined}
      android_ripple={{ color: c.onSurface + '1F' }}
      style={({ pressed }) => [styles.fila, pressed && { backgroundColor: c.onSurface + '0F' }]}>
      <View style={styles.textos}>
        <Texto rol="bodyLarge">{titulo}</Texto>
        <Texto rol="bodySmall" color="onSurfaceVariant">
          {ayuda}
        </Texto>
      </View>
      {externo ? (
        <Icono ios="arrow.up.right.square" android="open_in_new" size={20} />
      ) : (
        <Icono ios="chevron.right" android="chevron_right" size={20} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  contenido: { paddingVertical: espacio.xl, paddingHorizontal: espacio.s, paddingBottom: espacio.xxl },
  columna: { width: '100%', maxWidth: ANCHO_MAXIMO, alignSelf: 'center' },
  margen: { marginHorizontal: espacio.l },
  ayuda: { marginTop: espacio.xs },
  lista: { marginTop: espacio.l },
  fila: {
    minHeight: TOQUE_MINIMO + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacio.m,
    paddingVertical: espacio.m,
    paddingLeft: espacio.l,
    paddingRight: espacio.m,
    borderRadius: 12,
    marginTop: espacio.xs,
  },
  textos: { flex: 1, gap: 2 },
  version: { marginTop: espacio.xl },
});
