import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef } from 'react';
import { Image, StyleSheet, useColorScheme, View } from 'react-native';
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

/** Tamaño final del logotipo. */
const LOGO = 200;
/** Ancho del logotipo en el arranque nativo (imageWidth en app.json): se empieza ahí para que no salte. */
const LOGO_NATIVO = 120;
/** Fondos del arranque nativo (app.json). */
const FONDO = { claro: '#F8F9FF', oscuro: '#111418' };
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
        scale: interpolate(crece.get(), [0, 1], [LOGO_NATIVO / LOGO, 1]) + (reducido ? 0 : salida.get() * 0.06),
      },
    ],
  }));
  const estiloBrillo = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(brillo.get(), [0, 1], [-LOGO, LOGO]) }, { rotate: '20deg' }],
  }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.capa, { backgroundColor: fondo }, estiloCapa]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {!reducido && POMPAS.map((p) => <Pompa key={p.x} {...p} avance={pompas} />)}
      <Animated.View style={[styles.logo, estiloLogo]}>
        <Image
          source={require('@/assets/images/logo_arranque.png')}
          style={styles.imagen}
          fadeDuration={0}
          onLoad={empezar}
          accessibilityIgnoresInvertColors
        />
        <Animated.View style={[styles.brillo, estiloBrillo]}>
          <View style={[styles.franja, styles.franjaSuave]} />
          <View style={styles.franja} />
          <View style={[styles.franja, styles.franjaSuave]} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

type PropsPompa = (typeof POMPAS)[number] & { avance: SharedValue<number> };

function Pompa({ x, tam, sube, retraso, avance }: PropsPompa) {
  const estilo = useAnimatedStyle(() => {
    const t = interpolate(avance.get(), [retraso, retraso + 0.7], [0, 1], 'clamp');
    return {
      opacity: interpolate(t, [0, 0.2, 0.7, 1], [0, 0.9, 0.7, 0]),
      transform: [
        { translateX: x + Math.sin(t * Math.PI * 2) * 6 },
        { translateY: interpolate(t, [0, 1], [LOGO / 2 + 10, LOGO / 2 + 10 - sube]) },
        { scale: interpolate(t, [0, 1], [0.7, 1.1]) },
      ],
    };
  });
  return <Animated.View style={[styles.pompa, { width: tam, height: tam, borderRadius: tam / 2 }, estilo]} />;
}

const styles = StyleSheet.create({
  capa: { alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  logo: { width: LOGO, height: LOGO, borderRadius: LOGO / 2, overflow: 'hidden' },
  imagen: { width: LOGO, height: LOGO },
  brillo: { position: 'absolute', top: -LOGO * 0.25, left: LOGO / 2 - 30, height: LOGO * 1.5, flexDirection: 'row' },
  franja: { width: 28, backgroundColor: '#FFFFFF99' },
  franjaSuave: { width: 16, backgroundColor: '#FFFFFF4D' },
  pompa: { position: 'absolute', borderWidth: 1.5, borderColor: '#0099FF', backgroundColor: '#0099FF26' },
});
