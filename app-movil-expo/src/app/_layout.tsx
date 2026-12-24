import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useColorScheme } from 'react-native';

import { ArranqueAnimado } from '@/components/ArranqueAnimado';
import { AvisoInferior } from '@/components/AvisoInferior';
import { useVigilanteRed } from '@/hooks/useVigilanteRed';
import { prepararBaseDeDatos } from '@/lib/db';
import { useCitas } from '@/store/citas';
import { useReserva } from '@/store/reserva';
import { claro, oscuro } from '@/theme/colores';
import { MONTSERRAT } from '@/theme/tipografia';

// Sin la fuente de marca los títulos saltarían de letra al cargar: esperar con el arranque.
SplashScreen.preventAutoHideAsync();

/** Tema de navegación con los colores de la marca (fondos, cabeceras, pestañas). */
function temaNavegacion(esOscuro: boolean): Theme {
  const base = esOscuro ? DarkTheme : DefaultTheme;
  const c = esOscuro ? oscuro : claro;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: c.primary,
      background: c.background,
      card: c.surface,
      text: c.onSurface,
      border: c.outlineVariant,
      notification: c.error,
    },
  };
}

/** Hoja nativa: en iOS con asa y gesto para cerrarla; en Android, hoja inferior con esquinas de Material. */
const hoja = (detents: number[]) =>
  ({
    presentation: 'formSheet',
    sheetAllowedDetents: detents,
    sheetGrabberVisible: true,
    sheetCornerRadius: 28,
    sheetExpandsWhenScrolledToEdge: true,
    headerShown: false,
  }) as const;

export default function RootLayout() {
  const esOscuro = useColorScheme() === 'dark';
  const c = esOscuro ? oscuro : claro;
  const [fuentesListas, errorFuentes] = useFonts({
    [MONTSERRAT]: require('@/assets/fonts/Montserrat-Bold.ttf'),
  });
  const [baseLista, setBaseLista] = useState(false);
  const [arrancando, setArrancando] = useState(true);
  const iniciar = useReserva((s) => s.iniciar);
  useVigilanteRed();

  useEffect(() => {
    prepararBaseDeDatos()
      .catch((e) => console.error('No se pudo preparar la base de datos', e))
      .finally(() => setBaseLista(true));
  }, []);

  // Si la fuente fallara, la app sigue con la del sistema: no se queda en el arranque.
  const listo = (fuentesListas || !!errorFuentes) && baseLista;

  useEffect(() => {
    if (!listo) return;
    iniciar();
    useCitas.getState().cargar();
  }, [listo, iniciar]);

  if (!listo) return null;

  return (
    <ThemeProvider value={temaNavegacion(esOscuro)}>
      <StatusBar style={esOscuro ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.background } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="elegir-dia" options={hoja([0.75, 1])} />
        <Stack.Screen name="elegir-marca" options={hoja([0.75, 1])} />
        <Stack.Screen name="elegir-modelo" options={hoja([0.75, 1])} />
        <Stack.Screen name="tipo-lavado" options={hoja([0.6, 1])} />
        {/* Se abre entera: lo importante (los datos del Bizum) no debe quedar bajo el borde. */}
        <Stack.Screen name="cita/[id]" options={hoja([1])} />
        <Stack.Screen name="cancelar-cita" options={hoja([1])} />
        <Stack.Screen name="informacion" options={hoja([0.75, 1])} />
        <Stack.Screen name="licencias" options={hoja([1])} />
      </Stack>
      <AvisoInferior />
      {/* Encima de todo: recoge el logotipo del arranque nativo, lo anima y deja ver la app. */}
      {arrancando && <ArranqueAnimado alTerminar={() => setArrancando(false)} />}
    </ThemeProvider>
  );
}
