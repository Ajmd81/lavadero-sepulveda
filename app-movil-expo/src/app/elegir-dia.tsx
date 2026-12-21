import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Calendario } from '@/components/Calendario';
import { Texto } from '@/components/Texto';
import { rangoReservable } from '@/lib/validadorDias';
import { useReserva } from '@/store/reserva';
import { T } from '@/textos/es';
import { ANCHO_MAXIMO, espacio, useColores } from '@/theme';

/** Hoja «Elige el día»: al tocar un día válido se elige y se cierra. */
export default function ElegirDia() {
  const router = useRouter();
  const c = useColores();
  const fecha = useReserva((s) => s.fecha);
  const diasCerrados = useReserva((s) => s.diasCerrados);
  const elegirFecha = useReserva((s) => s.elegirFecha);
  const rango = rangoReservable(diasCerrados);

  return (
    <ScrollView style={{ backgroundColor: c.surfaceContainerLow }} contentContainerStyle={styles.contenido}>
      <View style={styles.columna}>
        <Texto rol="titleLarge" accessibilityRole="header">
          {T.tituloElegirFecha}
        </Texto>
        <Texto rol="bodyMedium" color="onSurfaceVariant" style={styles.horario}>
          {T.horarioApertura}
        </Texto>
        <Calendario
          rango={rango}
          seleccion={fecha}
          onElegir={(iso) => {
            elegirFecha(iso);
            router.back();
          }}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: espacio.xl, paddingBottom: espacio.xxl },
  columna: { width: '100%', maxWidth: ANCHO_MAXIMO, alignSelf: 'center' },
  horario: { marginTop: espacio.xs, marginBottom: espacio.l },
});
