import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { etiquetaLavado, lavadosDelCoche, type OpcionLavado } from '@/lib/catalogo';
import { precio } from '@/lib/formatos';
import { useReserva } from '@/store/reserva';
import { T } from '@/textos/es';
import { ANCHO_MAXIMO, espacio, TOQUE_MINIMO, useColores } from '@/theme';

/**
 * Hoja «Tipo de lavado» (AdaptadorLavados.kt): nombre, qué incluye y precio, para comparar de un vistazo.
 * Solo los del coche elegido: primero los de su tamaño y después los que valen para cualquiera.
 * Al tocar uno se elige y se cierra.
 */
export default function TipoLavado() {
  const router = useRouter();
  const c = useColores();
  const opciones = useReserva((s) => s.opciones);
  const elegido = useReserva((s) => s.tipo);
  const catalogoLocal = useReserva((s) => s.catalogoLocal);
  const elegirTipo = useReserva((s) => s.elegirTipo);
  const estadoLavados = useReserva((s) => s.estadoLavados);
  const marca = useReserva((s) => s.marca);
  const modelo = useReserva((s) => s.modelo);
  const { propios, generales } = lavadosDelCoche(
    opciones,
    estadoLavados.tipo === 'disponibles' ? estadoLavados.valores : [],
  );
  const grupos = [
    { titulo: T.lavadosPropios(`${marca?.nombre ?? ''} ${modelo?.nombre ?? ''}`.trim()), lavados: propios },
    { titulo: T.lavadosGenerales, lavados: generales },
  ].filter((g) => g.lavados.length > 0);

  return (
    <ScrollView style={{ backgroundColor: c.surfaceContainerLow }} contentContainerStyle={styles.contenido}>
      <View style={styles.columna}>
        <Texto rol="titleLarge" accessibilityRole="header" style={styles.margen}>
          {T.campoTipoLavado}
        </Texto>
        <Texto rol="bodyMedium" color="onSurfaceVariant" style={[styles.margen, styles.ayuda]}>
          {T.ayudaTipoLavado}
        </Texto>
        {catalogoLocal && (
          <Texto rol="bodySmall" color="tertiary" style={[styles.margen, styles.ayuda]}>
            {T.resumenPreciosSinConfirmar}
          </Texto>
        )}
        <View accessibilityRole="radiogroup">
          {grupos.map((g) => (
            <View key={g.titulo} style={styles.grupo}>
              <Texto rol="seccion" color="primary" accessibilityRole="header" style={styles.margen}>
                {g.titulo}
              </Texto>
              {g.lavados.map((o) => (
                <Fila
                  key={o.valor}
                  opcion={o}
                  elegida={o.valor === elegido?.valor}
                  onPress={() => {
                    elegirTipo(o);
                    router.back();
                  }}
                />
              ))}
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

function Fila({ opcion, elegida, onPress }: { opcion: OpcionLavado; elegida: boolean; onPress: () => void }) {
  const c = useColores();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: elegida, checked: elegida }}
      accessibilityLabel={[etiquetaLavado(opcion), opcion.descripcion].filter(Boolean).join('. ')}
      android_ripple={{ color: c.onSurface + '1F' }}
      style={({ pressed }) => [
        styles.fila,
        elegida && { backgroundColor: c.secondaryContainer },
        pressed && !elegida && { backgroundColor: c.onSurface + '0F' },
      ]}>
      <View style={styles.textos}>
        <Texto rol="bodyLarge" color={elegida ? 'onSecondaryContainer' : 'onSurface'}>
          {opcion.nombre}
        </Texto>
        {opcion.descripcion && (
          <Texto rol="bodySmall" color={elegida ? 'onSecondaryContainer' : 'onSurfaceVariant'}>
            {opcion.descripcion}
          </Texto>
        )}
      </View>
      <Texto rol="bodyLarge" color={elegida ? 'onSecondaryContainer' : 'onSurfaceVariant'} style={styles.precio}>
        {precio(opcion.precio)}
      </Texto>
      <View style={styles.marca}>
        {elegida && <Icono ios="checkmark" android="check" color="onSecondaryContainer" size={20} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  contenido: { paddingVertical: espacio.xl, paddingHorizontal: espacio.s, paddingBottom: espacio.xxl },
  columna: { width: '100%', maxWidth: ANCHO_MAXIMO, alignSelf: 'center' },
  margen: { marginHorizontal: espacio.l },
  ayuda: { marginTop: espacio.xs },
  grupo: { marginTop: espacio.xl },
  fila: {
    minHeight: TOQUE_MINIMO + 8,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espacio.m,
    paddingVertical: espacio.m,
    paddingLeft: espacio.l,
    paddingRight: espacio.s,
    borderRadius: 12,
    marginTop: espacio.xs,
  },
  textos: { flex: 1, gap: 2 },
  precio: { fontVariant: ['tabular-nums'] },
  marca: { width: 20, paddingTop: 2 },
});
