import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';

import { Cabecera } from '@/components/Cabecera';

type OpcionesPila = NonNullable<ComponentProps<typeof Stack>['screenOptions']>;

/** Cabecera de una pestaña: logotipo grande a la izquierda y título en Montserrat. */
export function opcionesCabecera(titulo: string): OpcionesPila {
  return { title: titulo, header: () => <Cabecera titulo={titulo} /> };
}
