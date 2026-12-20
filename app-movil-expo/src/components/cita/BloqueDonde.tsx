import { Linking, StyleSheet, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { NEGOCIO, T } from '@/textos/es';
import { espacio } from '@/theme';

/** «Dónde»: dirección del lavadero y «Cómo llegar» (abre la app de mapas o el navegador). */
export function BloqueDonde() {
  return (
    <View style={styles.bloque}>
      <Icono ios="mappin.and.ellipse" android="location_on" color="primary" />
      <View
        style={styles.textos}
        accessible
        accessibilityLabel={`${T.dondeTitulo}: ${NEGOCIO.direccionCalle}. ${NEGOCIO.direccionReferencia}`}>
        <Texto rol="labelMedium" color="onSurfaceVariant">
          {T.dondeTitulo}
        </Texto>
        <Texto rol="bodyLarge" selectable>
          {NEGOCIO.direccionCalle}
        </Texto>
        <Texto rol="bodyMedium" color="onSurfaceVariant">
          {NEGOCIO.direccionReferencia}
        </Texto>
      </View>
      <Boton
        texto={T.botonComoLlegar}
        variante="texto"
        onPress={() => Linking.openURL(NEGOCIO.urlMapa).catch(() => {})}
        accessibilityHint={`${NEGOCIO.direccionCalle}, ${NEGOCIO.direccionReferencia}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bloque: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: espacio.m,
    marginTop: espacio.l,
  },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 200, gap: 2 },
});
