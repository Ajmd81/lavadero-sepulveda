import { Image, Platform, StyleSheet } from 'react-native';

/**
 * Logotipo del lavadero en la barra superior (decorativo: el título ya dice dónde estás).
 * El PNG es circular con fondo transparente, así que vale igual en modo claro y oscuro.
 */
export function LogoCabecera() {
  return (
    <Image
      source={require('@/assets/images/logo_lavadero.png')}
      style={styles.logo}
      accessibilityIgnoresInvertColors
      accessible={false}
      importantForAccessibility="no"
    />
  );
}

const styles = StyleSheet.create({
  logo: {
    width: 32,
    height: 32,
    marginRight: Platform.OS === 'android' ? 16 : 0,
  },
});
