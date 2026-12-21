import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { RefreshControl, ScrollView, SectionList, StyleSheet, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { TarjetaCita } from '@/components/citas/TarjetaCita';
import { seccionesCitas } from '@/lib/filasCitas';
import { useCitas } from '@/store/citas';
import { useReserva } from '@/store/reserva';
import { T } from '@/textos/es';
import { ANCHO_MAXIMO, espacio, useColores } from '@/theme';

/** «Mis citas» (FragmentoListaCitas.kt): las reservadas desde este móvil, próximas primero y por día. */
export default function MisCitas() {
  const router = useRouter();
  const c = useColores();
  const citas = useCitas((s) => s.citas);
  const cargadas = useCitas((s) => s.cargadas);
  const recargando = useCitas((s) => s.sincronizandoManual);
  const opciones = useReserva((s) => s.opciones);

  const sincronizar = useCallback(async (manual: boolean) => {
    const hayRed = await useCitas.getState().sincronizar(manual);
    if (!hayRed) useReserva.getState().ponerConexion(false);
  }, []);

  // Al entrar en la pestaña se comprueba el estado con el lavadero (como mucho una vez por minuto).
  useFocusEffect(
    useCallback(() => {
      sincronizar(false);
    }, [sincronizar]),
  );

  // Antes de la primera lectura no se enseña nada (ni el estado vacío).
  if (!cargadas) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  if (citas.length === 0) {
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        contentContainerStyle={styles.vacio}>
        <Icono ios="calendar.badge.clock" android="event_busy" color="onSurfaceVariant" size={56} />
        <Texto rol="titleMedium" accessibilityRole="header" style={styles.vacioTitulo}>
          {T.vacioTitulo}
        </Texto>
        <Texto rol="bodyMedium" color="onSurfaceVariant" style={styles.vacioMensaje}>
          {T.vacioMensaje}
        </Texto>
        <Boton texto={T.botonReservarUnaCita} onPress={() => router.navigate('/reservar')} style={styles.vacioBoton} />
      </ScrollView>
    );
  }

  return (
    <SectionList
      sections={seccionesCitas(citas, opciones)}
      keyExtractor={(fila) => String(fila.cita.id)}
      contentInsetAdjustmentBehavior="automatic"
      testID="lista-citas"
      stickySectionHeadersEnabled={false}
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.lista}
      refreshControl={
        <RefreshControl
          refreshing={recargando}
          onRefresh={() => sincronizar(true)}
          tintColor={c.primary}
          colors={[c.primary]}
          progressBackgroundColor={c.surfaceContainerHigh}
        />
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.columna}>
          <Texto rol="seccion" color="primary" accessibilityRole="header" style={styles.cabecera}>
            {section.titulo}
          </Texto>
        </View>
      )}
      renderItem={({ item }) => (
        <View style={styles.columna}>
          <TarjetaCita
            fila={item}
            onPress={() =>
              router.push({ pathname: '/cita/[id]', params: { id: String(item.cita.id), modo: 'detalle' } })
            }
          />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  lista: { paddingHorizontal: espacio.l, paddingBottom: espacio.xxl },
  columna: { width: '100%', maxWidth: ANCHO_MAXIMO, alignSelf: 'center' },
  cabecera: { marginTop: espacio.xl, marginBottom: espacio.s },
  vacio: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: espacio.xxl },
  vacioTitulo: { marginTop: espacio.l, textAlign: 'center' },
  vacioMensaje: { marginTop: espacio.s, textAlign: 'center', maxWidth: 320 },
  vacioBoton: { marginTop: espacio.xl },
});
