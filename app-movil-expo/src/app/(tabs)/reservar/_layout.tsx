import { Stack } from 'expo-router';

import { opcionesCabecera } from '@/components/opcionesCabecera';
import { T } from '@/textos/es';

export default function ReservarLayout() {
  return <Stack screenOptions={opcionesCabecera(T.tituloReservar)} />;
}
