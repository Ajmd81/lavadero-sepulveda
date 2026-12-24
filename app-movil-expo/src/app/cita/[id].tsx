import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { BloqueDonde } from '@/components/cita/BloqueDonde';
import { FilaCopiable } from '@/components/cita/FilaCopiable';
import { nombreLavado } from '@/lib/catalogo';
import { citaPorId, type Cita } from '@/lib/db';
import { contenidoHoja, type AccionHoja, type Boton as BotonHoja, type ModoHoja } from '@/lib/hojaCita';
import { mostrarAviso } from '@/store/avisos';
import { useCitas } from '@/store/citas';
import { useReserva } from '@/store/reserva';
import { NEGOCIO, T } from '@/textos/es';
import { ANCHO_MAXIMO, espacio, useColores } from '@/theme';

/**
 * Hoja de una cita (HojaCita.kt).
 * - modo=confirmacion: justo después de reservar.
 * - modo=detalle: desde «Mis citas».
 */
export default function HojaCita() {
  const { id, modo: modoParam } = useLocalSearchParams<{ id: string; modo?: string }>();
  const modo: ModoHoja = modoParam === 'confirmacion' ? 'confirmacion' : 'detalle';
  const router = useRouter();
  const c = useColores();
  const opciones = useReserva((s) => s.opciones);
  // Se vuelve a leer si cambian las citas guardadas (p. ej. al comprobar el estado con el lavadero).
  const versionCitas = useCitas((s) => s.citas);
  const [cita, setCita] = useState<Cita | null>(null);

  useEffect(() => {
    let vigente = true;
    citaPorId(Number(id)).then((leida) => {
      if (vigente) setCita(leida);
    });
    return () => {
      vigente = false;
    };
  }, [id, versionCitas]);

  if (!cita) return <View style={{ flex: 1, backgroundColor: c.surfaceContainerLow }} />;

  const lavado = nombreLavado(cita.tipoLavado, opciones);
  const precio = opciones.find((o) => o.valor === cita.tipoLavado)?.precio ?? null;
  const h = contenidoHoja(cita, modo, lavado, precio);

  async function hacer(accion: AccionHoja) {
    if (!cita) return;
    switch (accion) {
      case 'bizumHecho': {
        const antes = await useCitas.getState().marcarPagoEnviado(cita.id);
        router.back();
        if (antes) {
          mostrarAviso(T.bizumMarcado, { texto: T.botonDeshacer, alPulsar: () => useCitas.getState().restaurar(antes) });
        }
        break;
      }
      case 'quitar': {
        const quitada = await useCitas.getState().quitar(cita.id);
        router.back();
        if (quitada) {
          mostrarAviso(T.citaQuitada, { texto: T.botonDeshacer, alPulsar: () => useCitas.getState().restaurar(quitada) });
        }
        break;
      }
      case 'verMisCitas':
        router.back();
        router.navigate('/mis-citas');
        break;
      case 'repetir':
        useReserva.getState().repetir(cita);
        router.back();
        router.navigate('/reservar');
        break;
      case 'llamar':
        Linking.openURL(`tel:${NEGOCIO.telefono}`).catch(() => {});
        break;
      case 'cancelar':
        router.push({ pathname: '/cancelar-cita', params: { id: String(cita.id) } });
        break;
      case 'hecho':
      case 'loHareLuego':
        router.back();
        break;
    }
  }

  const boton = (b: BotonHoja | null, variante: 'relleno' | 'contorno' | 'texto') =>
    b && <Boton key={b.accion} texto={b.texto} variante={variante} onPress={() => hacer(b.accion)} />;

  return (
    <ScrollView style={{ backgroundColor: c.surfaceContainerLow }} contentContainerStyle={styles.contenido}>
      <View style={styles.columna}>
        <Texto rol="headlineSmall" accessibilityRole="header">
          {h.titulo}
        </Texto>
        <Texto rol="titleMedium" style={styles.cuando}>
          {h.cuando}
        </Texto>
        {h.servicio ? (
          <Texto rol="bodyLarge" color="onSurfaceVariant">
            {h.servicio}
          </Texto>
        ) : null}

        {h.mostrarDonde && <BloqueDonde />}

        {h.pago && (
          <View style={[styles.pago, { backgroundColor: c.tertiaryContainer }]}>
            <View style={styles.tituloPago}>
              <Icono ios="eurosign.circle" android="euro" color="onTertiaryContainer" />
              <Texto rol="titleMedium" color="onTertiaryContainer" accessibilityRole="header" style={styles.flex}>
                {T.pagoTitulo}
              </Texto>
            </View>
            <Texto rol="bodyMedium" color="onTertiaryContainer" style={styles.explicacion}>
              {h.pago.explicacion}
            </Texto>
            <FilaCopiable etiqueta={T.pagoImporte} valor={h.pago.importe} paraCopiar={h.pago.importeCopia} />
            <FilaCopiable etiqueta={T.pagoNumero} valor={h.pago.numero} paraCopiar={h.pago.numeroCopia} />
            <FilaCopiable etiqueta={T.pagoConceptoEtiqueta} valor={h.pago.concepto} paraCopiar={h.pago.concepto} />
            <Texto rol="bodySmall" color="onTertiaryContainer" style={styles.ayudaConcepto}>
              {T.pagoConceptoAyuda}
            </Texto>
          </View>
        )}

        {h.notas.length > 0 && (
          <View style={styles.notas}>
            {h.notas.map((nota) => (
              <Texto key={nota} rol="bodyMedium" color="onSurfaceVariant">
                {nota}
              </Texto>
            ))}
          </View>
        )}

        <View style={styles.botones}>
          {boton(h.principal, 'relleno')}
          {boton(h.secundario, 'contorno')}
          {boton(h.cancelar, 'contorno')}
          {boton(h.terciario, 'texto')}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { padding: espacio.xl, paddingBottom: espacio.xxl },
  columna: { width: '100%', maxWidth: ANCHO_MAXIMO, alignSelf: 'center' },
  cuando: { marginTop: espacio.s },
  flex: { flex: 1 },
  pago: { marginTop: espacio.xl, padding: espacio.l, borderRadius: 16 },
  tituloPago: { flexDirection: 'row', alignItems: 'center', gap: espacio.m },
  explicacion: { marginTop: espacio.s },
  ayudaConcepto: { marginTop: espacio.xs },
  notas: { marginTop: espacio.xl, gap: espacio.m },
  botones: { marginTop: espacio.xl, gap: espacio.s },
});
