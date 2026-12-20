import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';

import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { T } from '@/textos/es';
import { espacio, TOQUE_MINIMO, useColores } from '@/theme';

type Props = {
  etiqueta: string;
  valor: string;
  /** Lo que se copia (p. ej. el importe sin «€»). */
  paraCopiar: string;
};

/**
 * Dato del Bizum con botón de copiar (fila_copiable.xml). La confirmación de «Copiado» sale en la propia
 * fila: la hoja tapa la pantalla de debajo y un aviso abajo no se vería.
 */
export function FilaCopiable({ etiqueta, valor, paraCopiar }: Props) {
  const c = useColores();
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(t);
  }, [copiado]);

  async function copiar() {
    await Clipboard.setStringAsync(paraCopiar);
    setCopiado(true);
    AccessibilityInfo.announceForAccessibility(`${T.copiado}: ${valor}`);
  }

  return (
    <View style={styles.fila}>
      <View style={styles.textos} accessible accessibilityLabel={`${etiqueta}: ${valor}`}>
        <Texto rol="labelMedium" color="onTertiaryContainer">
          {etiqueta}
        </Texto>
        <Texto rol="titleMedium" color="onTertiaryContainer" selectable style={styles.valor}>
          {valor}
        </Texto>
      </View>
      <Pressable
        onPress={copiar}
        accessibilityRole="button"
        accessibilityLabel={T.accionCopiar(etiqueta.toLowerCase())}
        android_ripple={{ color: c.onTertiaryContainer + '1F', borderless: true, radius: 24 }}
        style={({ pressed }) => [styles.boton, pressed && { backgroundColor: c.onTertiaryContainer + '14' }]}>
        <Icono
          ios={copiado ? 'checkmark' : 'doc.on.doc'}
          android={copiado ? 'check' : 'content_copy'}
          color="onTertiaryContainer"
          size={22}
        />
        {copiado && (
          <Texto rol="labelMedium" color="onTertiaryContainer">
            {T.copiado}
          </Texto>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginTop: espacio.m },
  textos: { flex: 1 },
  valor: { fontVariant: ['tabular-nums'] },
  boton: {
    minWidth: TOQUE_MINIMO,
    minHeight: TOQUE_MINIMO,
    borderRadius: TOQUE_MINIMO / 2,
    paddingHorizontal: espacio.m,
    flexDirection: 'row',
    gap: espacio.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
