import { SymbolView, type SymbolViewProps } from 'expo-symbols';

import { useColores, type Colores } from '@/theme';

type Props = {
  /** SF Symbol en iOS y Material Symbol en Android: el icono propio de cada sistema. */
  ios: Extract<SymbolViewProps['name'], string>;
  android: NonNullable<Exclude<SymbolViewProps['name'], string>['android']>;
  color?: keyof Colores;
  size?: number;
};

/** Icono decorativo (el texto de al lado ya dice lo que es): no lo lee el lector de pantalla. */
export function Icono({ ios, android, color = 'onSurfaceVariant', size = 24 }: Props) {
  const c = useColores();
  return (
    <SymbolView
      name={{ ios, android }}
      tintColor={c[color]}
      size={size}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    />
  );
}
