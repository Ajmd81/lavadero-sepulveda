import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogoCabecera } from '@/components/LogoCabecera';
import { Texto } from '@/components/Texto';
import { espacio, useColores } from '@/theme';

const LOGO = 96;
/** Con el móvil en horizontal casi no hay alto: logotipo pequeño para no tapar el formulario. */
const LOGO_APAISADO = 48;
const ALTO_APAISADO = 500;

/** Cabecera de una pestaña: logotipo grande y título. La barra nativa no admite un logotipo de este alto. */
export function Cabecera({ titulo }: { titulo: string }) {
  const c = useColores();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <View
      style={[
        styles.barra,
        {
          backgroundColor: c.surface,
          paddingTop: insets.top + espacio.s,
          paddingLeft: insets.left + espacio.l,
          paddingRight: insets.right + espacio.l,
        },
      ]}>
      <LogoCabecera tam={height < ALTO_APAISADO ? LOGO_APAISADO : LOGO} />
      <Texto rol="titleLarge" accessibilityRole="header" style={styles.titulo}>
        {titulo}
      </Texto>
    </View>
  );
}

const styles = StyleSheet.create({
  barra: { flexDirection: 'row', alignItems: 'center', gap: espacio.l, paddingBottom: espacio.s },
  titulo: { flex: 1 },
});
