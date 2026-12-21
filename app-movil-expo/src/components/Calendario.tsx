import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import {
  INICIALES_SEMANA,
  NOMBRES_SEMANA,
  compararMes,
  mesDe,
  semanasDelMes,
  sumarMeses,
} from '@/lib/calendario';
import { fechaLargaMayuscula, hoyIso, mesYAnio } from '@/lib/formatos';
import { esDiaValido, type RangoReservable } from '@/lib/validadorDias';
import { espacio, TOQUE_MINIMO, useColores } from '@/theme';

/**
 * Las 7 columnas tienen un ancho fijo (un séptimo de la pantalla): por encima del doble, «28» ya no cabe
 * en su celda y se partiría en dos líneas. El mes y los botones sí crecen sin límite.
 */
const ESCALA_MAXIMA_REJILLA = 2;

type Props = {
  rango: RangoReservable;
  seleccion: string | null;
  onElegir: (iso: string) => void;
};

/**
 * Calendario propio (el selector de fechas del sistema no deja desactivar días concretos):
 * solo se pueden tocar los días que admite validadorDias (sin domingos, cerrados ni fuera de plazo).
 */
export function Calendario({ rango, seleccion, onElegir }: Props) {
  const c = useColores();
  const primerMes = mesDe(rango.primero);
  const ultimoMes = mesDe(rango.ultimo);
  const [mes, setMes] = useState(() => mesDe(seleccion ?? rango.primero));
  const hayAnterior = compararMes(mes, primerMes) > 0;
  const haySiguiente = compararMes(mes, ultimoMes) < 0;
  const hoy = hoyIso();
  const titulo = mesYAnio(mes.anio, mes.mes0);

  return (
    <View>
      <View style={styles.cabecera}>
        <Texto rol="titleMedium" style={styles.mes} accessibilityRole="header" accessibilityLiveRegion="polite">
          {titulo.charAt(0).toUpperCase() + titulo.slice(1)}
        </Texto>
        <BotonMes
          anterior
          disabled={!hayAnterior}
          etiqueta={`Mes anterior, ${mesYAnio(sumarMeses(mes, -1).anio, sumarMeses(mes, -1).mes0)}`}
          onPress={() => setMes(sumarMeses(mes, -1))}
        />
        <BotonMes
          disabled={!haySiguiente}
          etiqueta={`Mes siguiente, ${mesYAnio(sumarMeses(mes, 1).anio, sumarMeses(mes, 1).mes0)}`}
          onPress={() => setMes(sumarMeses(mes, 1))}
        />
      </View>

      <View style={styles.fila} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {INICIALES_SEMANA.map((inicial, i) => (
          <View key={NOMBRES_SEMANA[i]} style={styles.celda}>
            <Texto rol="bodySmall" color="onSurfaceVariant" maxFontSizeMultiplier={ESCALA_MAXIMA_REJILLA}>
              {inicial}
            </Texto>
          </View>
        ))}
      </View>

      {semanasDelMes(mes.anio, mes.mes0).map((semana, s) => (
        <View key={s} style={styles.fila}>
          {semana.map((iso, d) => {
            if (!iso) return <View key={d} style={styles.celda} />;
            const valido = esDiaValido(iso, rango);
            const elegido = iso === seleccion;
            const esHoy = iso === hoy;
            return (
              <Pressable
                key={iso}
                disabled={!valido}
                onPress={() => onElegir(iso)}
                accessibilityRole="button"
                accessibilityLabel={`${fechaLargaMayuscula(iso)}${esHoy ? ', hoy' : ''}${valido ? '' : ', no disponible'}`}
                accessibilityState={{ selected: elegido, disabled: !valido }}
                style={styles.celda}>
                {({ pressed }) => (
                  <View
                    style={[
                      styles.dia,
                      elegido && { backgroundColor: c.primary },
                      !elegido && esHoy && { borderWidth: 1, borderColor: c.primary },
                      !elegido && pressed && { backgroundColor: c.onSurface + '1F' },
                    ]}>
                    <Texto
                      rol="bodyLarge"
                      color={elegido ? 'onPrimary' : esHoy ? 'primary' : 'onSurface'}
                      maxFontSizeMultiplier={ESCALA_MAXIMA_REJILLA}
                      style={[styles.numero, !valido && styles.noValido]}>
                      {Number(iso.slice(8))}
                    </Texto>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function BotonMes({
  anterior,
  disabled,
  etiqueta,
  onPress,
}: {
  anterior?: boolean;
  disabled: boolean;
  etiqueta: string;
  onPress: () => void;
}) {
  const c = useColores();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityState={{ disabled }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.botonMes,
        pressed && { backgroundColor: c.onSurface + '1F' },
        disabled && styles.noValido,
      ]}>
      <Icono
        ios={anterior ? 'chevron.left' : 'chevron.right'}
        android={anterior ? 'chevron_left' : 'chevron_right'}
        color="onSurfaceVariant"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cabecera: { flexDirection: 'row', alignItems: 'center', marginBottom: espacio.s },
  mes: { flex: 1 },
  botonMes: {
    width: TOQUE_MINIMO,
    height: TOQUE_MINIMO,
    borderRadius: TOQUE_MINIMO / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fila: { flexDirection: 'row' },
  celda: { flex: 1, minHeight: TOQUE_MINIMO, alignItems: 'center', justifyContent: 'center', paddingVertical: 2 },
  dia: {
    minWidth: 40,
    minHeight: 40,
    paddingHorizontal: 4,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numero: { fontVariant: ['tabular-nums'], textAlign: 'center' },
  noValido: { opacity: 0.38 },
});
