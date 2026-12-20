import { Stack } from 'expo-router';

import { opcionesCabecera } from '@/components/opcionesCabecera';
import { T } from '@/textos/es';
import { useColores } from '@/theme';

export default function ReservarLayout() {
  const c = useColores();
  return <Stack screenOptions={opcionesCabecera(c, T.tituloReservar)} />;
}
