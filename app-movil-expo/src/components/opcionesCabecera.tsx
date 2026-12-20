import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';

import { LogoCabecera } from '@/components/LogoCabecera';
import { type Colores } from '@/theme';
import { MONTSERRAT } from '@/theme/tipografia';

type OpcionesPila = NonNullable<ComponentProps<typeof Stack>['screenOptions']>;

/** Cabecera de una pestaña: logotipo a la izquierda y título en Montserrat (como la Toolbar de Kotlin). */
export function opcionesCabecera(c: Colores, titulo: string): OpcionesPila {
  return {
    title: titulo,
    headerLeft: () => <LogoCabecera />,
    headerTitleStyle: { fontFamily: MONTSERRAT, fontSize: 20, color: c.onSurface },
    headerTintColor: c.primary,
    headerShadowVisible: false,
  };
}
