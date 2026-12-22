import { SectionList, StyleSheet, View } from 'react-native';

import { Texto } from '@/components/Texto';
import { paquetesConLicencia, textosDeLicencia, type PaqueteConLicencia } from '@/licencias';
import { T } from '@/textos/es';
import { ANCHO_MAXIMO, espacio, useColores } from '@/theme';

type Fila = { tipo: 'paquete'; paquete: PaqueteConLicencia } | { tipo: 'texto'; id: string; texto: string | null };

const PAQUETES = paquetesConLicencia();
const SECCIONES = [
  { clave: 'paquetes', titulo: null, data: PAQUETES.map((p): Fila => ({ tipo: 'paquete', paquete: p })) },
  {
    clave: 'textos',
    titulo: T.licenciasTextos,
    data: textosDeLicencia().map(({ id, texto }): Fila => ({ tipo: 'texto', id, texto })),
  },
];

/**
 * Hoja «Licencias de código abierto»: cada biblioteca con su licencia y su copyright, y al final
 * el texto completo de cada licencia una vez. Los datos los genera scripts/generar-licencias.mjs.
 */
export default function Licencias() {
  const c = useColores();
  return (
    <SectionList
      sections={SECCIONES}
      keyExtractor={(f) => (f.tipo === 'paquete' ? `${f.paquete.nombre}@${f.paquete.version}` : `texto-${f.id}`)}
      stickySectionHeadersEnabled={false}
      initialNumToRender={20}
      style={{ backgroundColor: c.surfaceContainerLow }}
      contentContainerStyle={styles.contenido}
      ListHeaderComponent={
        <View style={styles.columna}>
          <Texto rol="titleLarge" accessibilityRole="header">
            {T.infoLicencias}
          </Texto>
          <Texto rol="bodyMedium" color="onSurfaceVariant" style={styles.ayuda}>
            {T.licenciasIntro(PAQUETES.length)}
          </Texto>
        </View>
      }
      renderSectionHeader={({ section }) =>
        section.titulo ? (
          <View style={styles.columna}>
            <Texto rol="seccion" color="primary" accessibilityRole="header" style={styles.seccion}>
              {section.titulo}
            </Texto>
          </View>
        ) : null
      }
      renderItem={({ item }) =>
        item.tipo === 'paquete' ? (
          <View style={[styles.columna, styles.paquete]} accessible>
            <Texto rol="bodyMedium">
              {item.paquete.nombre} <Texto rol="bodySmall" color="onSurfaceVariant">{item.paquete.version}</Texto>
            </Texto>
            <Texto rol="bodySmall" color="onSurfaceVariant">
              {[item.paquete.licencia, ...item.paquete.copyright].join(' · ')}
            </Texto>
          </View>
        ) : (
          <View style={[styles.columna, styles.texto]}>
            <Texto rol="titleSmall" accessibilityRole="header">
              {item.id}
            </Texto>
            <Texto rol="bodySmall" color="onSurfaceVariant" selectable>
              {item.texto ?? T.licenciaSinTexto(item.id)}
            </Texto>
          </View>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  contenido: { paddingVertical: espacio.xl, paddingHorizontal: espacio.l, paddingBottom: espacio.xxl },
  columna: { width: '100%', maxWidth: ANCHO_MAXIMO, alignSelf: 'center' },
  ayuda: { marginTop: espacio.xs, marginBottom: espacio.m },
  seccion: { marginTop: espacio.xl, marginBottom: espacio.xs },
  paquete: { paddingVertical: espacio.s, gap: 2 },
  texto: { paddingVertical: espacio.m, gap: espacio.xs },
});
