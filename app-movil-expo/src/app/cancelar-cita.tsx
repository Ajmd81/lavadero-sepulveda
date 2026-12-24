import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { CampoTexto } from '@/components/reserva/CampoTexto';
import { nombreLavado } from '@/lib/catalogo';
import { citaPorId, type Cita } from '@/lib/db';
import { fechaLargaMayuscula } from '@/lib/formatos';
import { senalPagada } from '@/lib/hojaCita';
import { mostrarAviso } from '@/store/avisos';
import { useCitas } from '@/store/citas';
import { useReserva } from '@/store/reserva';
import { T } from '@/textos/es';
import { ANCHO_MAXIMO, espacio, TOQUE_MINIMO, useColores } from '@/theme';

const MAX_COMENTARIO = 500;

/**
 * Hoja «Cancelar la cita»: el motivo (obligatorio), un comentario para el lavadero y la confirmación.
 * Con «Otro motivo» el comentario es obligatorio. Al cancelar, vuelve al detalle, que ya la muestra cancelada.
 */
export default function CancelarCita() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const c = useColores();
  const opciones = useReserva((s) => s.opciones);
  const [cita, setCita] = useState<Cita | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);
  const [comentario, setComentario] = useState('');
  const [intentado, setIntentado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    citaPorId(Number(id)).then((leida) => {
      if (vigente) setCita(leida);
    });
    return () => {
      vigente = false;
    };
  }, [id]);

  if (!cita) return <View style={{ flex: 1, backgroundColor: c.surfaceContainerLow }} />;

  const comentarioObligatorio = motivo === 'OTRO';
  const errorMotivo = intentado && !motivo ? T.cancelarErrorMotivo : null;
  const errorComentario = intentado && comentarioObligatorio && !comentario.trim() ? T.cancelarErrorComentario : null;

  async function confirmar() {
    if (!cita || enviando) return;
    setIntentado(true);
    setError(null);
    if (!motivo || (comentarioObligatorio && !comentario.trim())) return;
    setEnviando(true);
    const r = await useCitas.getState().cancelar(cita.id, motivo, comentario);
    setEnviando(false);
    if (r.ok) {
      router.back();
      mostrarAviso(T.citaCancelada);
    } else {
      setError(r.mensaje);
    }
  }

  return (
    <ScrollView
      style={{ backgroundColor: c.surfaceContainerLow }}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      <View style={styles.columna}>
        <Texto rol="headlineSmall" accessibilityRole="header">
          {T.cancelarTitulo}
        </Texto>
        <Texto rol="titleMedium" style={styles.cuando}>
          {T.citaCuando(fechaLargaMayuscula(cita.fecha), cita.hora)}
        </Texto>
        <Texto rol="bodyLarge" color="onSurfaceVariant">
          {[nombreLavado(cita.tipoLavado, opciones), cita.modeloCoche].filter((t) => t.trim()).join(' · ')}
        </Texto>

        <Texto
          rol="seccion"
          color={errorMotivo ? 'error' : 'primary'}
          accessibilityRole="header"
          style={styles.pregunta}>
          {T.cancelarPregunta}
        </Texto>
        {errorMotivo && (
          <Texto rol="bodySmall" color="error" style={styles.errorMotivo}>
            {errorMotivo}
          </Texto>
        )}
        <View accessibilityRole="radiogroup" style={styles.motivos}>
          {T.cancelarMotivos.map((m) => {
            const elegido = m.codigo === motivo;
            return (
              <Pressable
                key={m.codigo}
                onPress={() => setMotivo(m.codigo)}
                disabled={enviando}
                accessibilityRole="radio"
                accessibilityState={{ selected: elegido, checked: elegido, disabled: enviando }}
                android_ripple={{ color: c.onSurface + '1F' }}
                style={({ pressed }) => [
                  styles.motivo,
                  elegido && { backgroundColor: c.secondaryContainer },
                  pressed && !elegido && { backgroundColor: c.onSurface + '0F' },
                ]}>
                <Texto rol="bodyLarge" color={elegido ? 'onSecondaryContainer' : 'onSurface'} style={styles.flex}>
                  {m.texto}
                </Texto>
                <View style={styles.marca}>
                  {elegido && <Icono ios="checkmark" android="check" color="onSecondaryContainer" size={20} />}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.comentario}>
          <CampoTexto
            etiqueta={comentarioObligatorio ? T.cancelarComentarioObligatorio : T.cancelarComentario}
            ayuda={T.cancelarComentarioAyuda}
            error={errorComentario}
            value={comentario}
            onChangeText={setComentario}
            editable={!enviando}
            multiline
            maxLength={MAX_COMENTARIO}
            numberOfLines={4}
            textAlignVertical="top"
          />
        </View>

        <View style={styles.notas}>
          {senalPagada(cita) && (
            <Texto rol="bodyMedium" color="onSurface">
              {T.cancelarSenal}
            </Texto>
          )}
          <Texto rol="bodyMedium" color="onSurfaceVariant">
            {T.cancelarAviso}
          </Texto>
          {error && (
            <Texto rol="bodyMedium" color="error" accessibilityLiveRegion="polite">
              {error}
            </Texto>
          )}
        </View>

        <View style={styles.botones}>
          <Boton
            texto={enviando ? T.botonCancelando : T.botonConfirmarCancelar}
            variante="peligro"
            disabled={enviando}
            onPress={confirmar}
          />
          <Boton texto={T.botonNoCancelar} variante="texto" disabled={enviando} onPress={() => router.back()} />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: espacio.xl, paddingBottom: espacio.xxl },
  columna: { width: '100%', maxWidth: ANCHO_MAXIMO, alignSelf: 'center' },
  cuando: { marginTop: espacio.s },
  pregunta: { marginTop: espacio.xl },
  errorMotivo: { marginTop: espacio.xs },
  motivos: { marginTop: espacio.s, marginHorizontal: -espacio.s },
  motivo: {
    minHeight: TOQUE_MINIMO,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacio.m,
    paddingVertical: espacio.m,
    paddingLeft: espacio.l,
    paddingRight: espacio.s,
    borderRadius: 12,
    marginTop: espacio.xs,
  },
  flex: { flex: 1 },
  marca: { width: 20 },
  comentario: { marginTop: espacio.l },
  notas: { marginTop: espacio.xl, gap: espacio.m },
  botones: { marginTop: espacio.xl, gap: espacio.s },
});
