import { NativeTabs } from 'expo-router/native-tabs';

import { T } from '@/textos/es';
import { useColores } from '@/theme';

/**
 * Dos pestañas nativas (barra de iOS y barra de navegación de Material en Android):
 * Reservar y Mis citas. Cada una tiene su pila con cabecera (reservar/_layout, mis-citas/_layout).
 */
export default function PestanasLayout() {
  const c = useColores();
  return (
    <NativeTabs
      tintColor={c.primary}
      backgroundColor={c.surfaceContainer}
      indicatorColor={c.secondaryContainer}
      iconColor={{ default: c.onSurfaceVariant, selected: c.onSecondaryContainer }}
      labelStyle={{ default: { color: c.onSurfaceVariant }, selected: { color: c.onSurface } }}>
      <NativeTabs.Trigger name="reservar">
        <NativeTabs.Trigger.Label>{T.navReservar}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar.badge.plus" md="calendar_add_on" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="mis-citas">
        <NativeTabs.Trigger.Label>{T.navMisCitas}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="list.bullet" md="list" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
