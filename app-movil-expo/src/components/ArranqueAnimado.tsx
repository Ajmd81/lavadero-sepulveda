import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef } from 'react';
import { Image, StyleSheet, useColorScheme, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/** Tamaño final del logotipo: 600 o, si no cabe (todos los móviles), casi todo el ancho de la pantalla. */
const LOGO_MAXIMO = 600;
const PARTE_PANTALLA = 0.92;
/** Tamaño de logotipo para el que están medidas las pompas y el brillo; se escalan con el real. */
const LOGO_BASE = 200;
/** Ancho del logotipo en el arranque nativo (imageWidth en app.json): se empieza ahí para que no salte. */
const LOGO_NATIVO = 120;
/** Fondos del arranque nativo (app.json). */
const FONDO = { claro: '#F8FAFC', oscuro: '#0F172A' };
/** Si la imagen no avisa de que ha cargado, se sigue igualmente: nunca quedarse en el arranque. */
const ESPERA_MAXIMA_MS = 800;

const SALIR_SUAVE = Easing.bezier(0.23, 1, 0.32, 1);
const MOVER = Easing.bezier(0.45, 0, 0.55, 1);

/** Pompas de jabón: posición horizontal desde el centro, tamaño, altura que suben y retraso (0-1). */
const POMPAS = [
  { x: -104, tam: 22, sube: 190, retraso: 0 },
  { x: -62, tam: 12, sube: 240, retraso: 0.18 },
  { x: -20, tam: 16, sube: 210, retraso: 0.3 },
  { x: 30, tam: 10, sube: 250, retraso: 0.08 },
  { x: 72, tam: 18, sube: 220, retraso: 0.24 },
  { x: 108, tam: 13, sube: 180, retraso: 0.12 },
];

/**
 * Al abrir la app: el logotipo crece, le pasa un brillo de recién lavado y suben unas pompas (unos 2 s).
 * Con «Reducir movimiento» el logotipo se queda quieto y solo se funde.
 */
export function ArranqueAnimado({ alTerminar }: { alTerminar: () => void }) {
  const fondo = useColorScheme() === 'dark' ? FONDO.oscuro : FONDO.claro;
  const reducido = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const logo = Math.min(LOGO_MAXIMO, Math.min(width, height) * PARTE_PANTALLA);
  const escala = logo / LOGO_BASE;
  const crece = useSharedValue(0);
  const brillo = useSharedValue(0);
  const pompas = useSharedValue(0);
  const salida = useSharedValue(0);
  const empezado = useRef(false);

  function empezar() {
    if (empezado.current) return;
    empezado.current = true;
    SplashScreen.hide();
    if (!reducido) {
      crece.set(withTiming(1, { duration: 700, easing: SALIR_SUAVE }));
      pompas.set(withTiming(1, { duration: 1900, easing: Easing.linear }));
      brillo.set(withDelay(550, withTiming(1, { duration: 750, easing: MOVER })));
    }
    // El fundido no es movimiento: también con «Reducir movimiento» (si no, el logotipo no se vería).
    salida.set(
      withDelay(
        reducido ? 900 : 1600,
        withTiming(1, { duration: 300, easing: SALIR_SUAVE, reduceMotion: ReduceMotion.Never }, () => {
          scheduleOnRN(alTerminar);
        }),
        ReduceMotion.Never,
      ),
    );
  }

  const alCargar = useRef(empezar);
  useEffect(() => {
    const t = setTimeout(() => alCargar.current(), ESPERA_MAXIMA_MS);
    return () => clearTimeout(t);
  }, []);

  const estiloCapa = useAnimatedStyle(() => ({ opacity: 1 - salida.get() }));
  const estiloLogo = useAnimatedStyle(() => ({
    transform: [
      {
        scale: reducido ? 1 : interpolate(crece.get(), [0, 1], [LOGO_NATIVO / logo, 1]) + salida.get() * 0.06,
      },
    ],
  }));
  const estiloBrillo = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(brillo.get(), [0, 1], [-logo, logo]) }, { rotate: '20deg' }],
  }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.capa, { backgroundColor: fondo }, estiloCapa]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {!reducido && POMPAS.map((p) => <Pompa key={p.x} {...p} escala={escala} avance={pompas} />)}
      <Animated.View style={[styles.logo, { width: logo, height: logo, borderRadius: logo / 2 }, estiloLogo]}>
        <Image
          source={require('@/assets/images/logo_arranque.png')}
          style={{ width: logo, height: logo }}
          fadeDuration={0}
          onLoad={empezar}
          accessibilityIgnoresInvertColors
        />
        <Animated.View
          style={[styles.brillo, { top: -logo * 0.25, left: logo / 2 - 30 * escala, height: logo * 1.5 }, estiloBrillo]}>
          <View style={[styles.franjaSuave, { width: 16 * escala }]} />
          <View style={[styles.franja, { width: 28 * escala }]} />
          <View style={[styles.franjaSuave, { width: 16 * escala }]} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

type PropsPompa = (typeof POMPAS)[number] & { escala: number; avance: SharedValue<number> };

function Pompa({ x, tam, sube, retraso, escala, avance }: PropsPompa) {
  const lado = tam * escala;
  const abajo = (LOGO_BASE / 2 + 10) * escala;
  const estilo = useAnimatedStyle(() => {
    const t = interpolate(avance.get(), [retraso, retraso + 0.7], [0, 1], 'clamp');
    return {
      opacity: interpolate(t, [0, 0.2, 0.7, 1], [0, 0.9, 0.7, 0]),
      transform: [
        { translateX: x * escala + Math.sin(t * Math.PI * 2) * 6 },
        { translateY: interpolate(t, [0, 1], [abajo, abajo - sube * escala]) },
        { scale: interpolate(t, [0, 1], [0.7, 1.1]) },
      ],
    };
  });
  return <Animated.View style={[styles.pompa, { width: lado, height: lado, borderRadius: lado / 2 }, estilo]} />;
}

const styles = StyleSheet.create({
  capa: { alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  logo: { overflow: 'hidden' },
  brillo: { position: 'absolute', flexDirection: 'row' },
  franja: { backgroundColor: '#FFFFFF99' },
  franjaSuave: { backgroundColor: '#FFFFFF4D' },
  pompa: { position: 'absolute', borderWidth: 1.5, borderColor: '#0099FF', backgroundColor: '#0099FF26' },
});
