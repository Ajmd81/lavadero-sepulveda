import { Stack } from 'expo-router';

import { opcionesCabecera } from '@/components/opcionesCabecera';
import { T } from '@/textos/es';

export default function MisCitasLayout() {
  return <Stack screenOptions={opcionesCabecera(T.tituloMisCitas)} />;
}
