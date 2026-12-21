import { Image } from 'react-native';

/**
 * Logotipo del lavadero en la cabecera (decorativo: el título ya dice dónde estás).
 * El PNG es circular con fondo transparente, así que vale igual en modo claro y oscuro.
 */
export function LogoCabecera({ tam }: { tam: number }) {
  return (
    <Image
      source={require('@/assets/images/logo_arranque.png')}
      style={{ width: tam, height: tam }}
      accessibilityIgnoresInvertColors
      accessible={false}
      importantForAccessibility="no"
    />
  );
}
