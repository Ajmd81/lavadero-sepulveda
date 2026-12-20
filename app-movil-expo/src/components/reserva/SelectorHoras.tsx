import { Pressable, StyleSheet, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Texto } from '@/components/Texto';
import type { EstadoHoras } from '@/store/reserva';
import { T } from '@/textos/es';
import { espacio, TOQUE_MINIMO, useColores } from '@/theme';

/** Las horas desde esta van en «A mediodía» y, desde la de tarde, en «Por la tarde». */
const HORA_MEDIODIA = 12;
const HORA_TARDE = 16;

type Props = {
  estado: EstadoHoras;
  seleccion: string | null;
  /** Error de validación (al pulsar Reservar sin elegir hora). */
  error: string | null;
  disabled: boolean;
  onElegir: (hora: string) => void;
  onReintentar: () => void;
};

/** Horas libres como chips en dos tramos y, debajo, el estado (buscando, cuántas quedan, error…). */
export function SelectorHoras({ estado, seleccion, error, disabled, onElegir, onReintentar }: Props) {
  const horas = estado.tipo === 'disponibles' ? estado.horas : [];
  const horaDe = (h: string) => parseInt(h, 10) || 0;
  const tramos = [
    { titulo: T.horasManana, horas: horas.filter((h) => horaDe(h) < HORA_MEDIODIA) },
    { titulo: T.horasMediodia, horas: horas.filter((h) => horaDe(h) >= HORA_MEDIODIA && horaDe(h) < HORA_TARDE) },
    { titulo: T.horasTarde, horas: horas.filter((h) => horaDe(h) >= HORA_TARDE) },
  ].filter((t) => t.horas.length > 0);
  // Con un solo tramo, su título no aporta nada.
  const conTitulos = tramos.length > 1;

  let texto: string | null;
  let esError = false;
  if (error) [texto, esError] = [error, true];
  else if (estado.tipo === 'cargando') texto = T.ayudaHoraCargando;
  else if (estado.tipo === 'disponibles') texto = seleccion ? null : T.ayudaHoraDisponibles(horas.length);
  else if (estado.tipo === 'sinHuecos') [texto, esError] = [T.errorHoraSinHuecos, true];
  else if (estado.tipo === 'error') [texto, esError] = [estado.mensaje, true];
  else texto = T.ayudaHoraSinFecha;

  return (
    <View style={styles.contenedor}>
      {/* Como en los campos con caja: la etiqueta se pone en rojo cuando falta elegir la hora. */}
      <Texto rol="bodyMedium" color={error ? 'error' : 'onSurfaceVariant'} accessibilityRole="header">
        {T.campoHora}
      </Texto>
      {tramos.map((t) => (
        <Tramo
          key={t.titulo}
          titulo={conTitulos ? t.titulo : null}
          horas={t.horas}
          {...{ seleccion, disabled, onElegir }}
        />
      ))}
      {(texto || estado.tipo === 'error') && (
        <View style={styles.estado}>
          {texto && (
            <Texto
              rol="bodySmall"
              color={esError ? 'error' : 'onSurfaceVariant'}
              style={styles.textoEstado}
              accessibilityLiveRegion="polite">
              {texto}
            </Texto>
          )}
          {estado.tipo === 'error' && <Boton texto={T.botonReintentar} variante="texto" onPress={onReintentar} />}
        </View>
      )}
    </View>
  );
}

function Tramo({
  titulo,
  horas,
  seleccion,
  disabled,
  onElegir,
}: {
  titulo: string | null;
  horas: string[];
  seleccion: string | null;
  disabled: boolean;
  onElegir: (hora: string) => void;
}) {
  const c = useColores();
  return (
    <View style={styles.tramo}>
      {titulo && (
        <Texto rol="labelMedium" color="onSurfaceVariant" style={styles.tituloTramo}>
          {titulo}
        </Texto>
      )}
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={titulo ?? T.campoHora}>
        {horas.map((hora) => {
          const elegida = hora === seleccion;
          return (
            <Pressable
              key={hora}
              onPress={() => onElegir(hora)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityLabel={hora}
              accessibilityState={{ selected: elegida, checked: elegida, disabled }}
              android_ripple={{ color: c.onSurface + '1F', borderless: false }}
              // Toque de 48 de alto; el chip visible mide 32 (Material 3).
              style={styles.toque}>
              <View
                style={[
                  styles.chip,
                  elegida
                    ? { backgroundColor: c.secondaryContainer, borderColor: c.secondaryContainer }
                    : { borderColor: c.outline },
                  disabled && { opacity: 0.38 },
                ]}>
                <Texto
                  rol="labelLarge"
                  color={elegida ? 'onSecondaryContainer' : 'onSurfaceVariant'}
                  style={styles.textoChip}>
                  {hora}
                </Texto>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { marginTop: espacio.l },
  tramo: { marginTop: espacio.s },
  tituloTramo: { marginBottom: espacio.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espacio.s },
  toque: { minHeight: TOQUE_MINIMO, justifyContent: 'center' },
  chip: {
    minHeight: 32,
    minWidth: 72,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: espacio.l,
    paddingVertical: espacio.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Cifras de ancho fijo: «10:00» y «11:30» miden lo mismo, la rejilla no baila.
  textoChip: { fontVariant: ['tabular-nums'] },
  estado: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: espacio.xs, gap: espacio.s },
  textoEstado: { flexShrink: 1, flexGrow: 1, marginHorizontal: espacio.l, minWidth: 160 },
});
