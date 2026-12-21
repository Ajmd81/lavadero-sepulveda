import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icono } from '@/components/Icono';
import { Texto } from '@/components/Texto';
import { CampoTexto } from '@/components/reserva/CampoTexto';
import { clave } from '@/lib/coches';
import { NEGOCIO, T } from '@/textos/es';
import { ANCHO_MAXIMO, espacio, TOQUE_MINIMO, useColores } from '@/theme';

type Props<O extends { nombre: string }> = {
  titulo: string;
  subtitulo?: string;
  /** Etiqueta del buscador. */
  buscar: string;
  opciones: readonly O[];
  /** Nombre de la opción ya elegida. */
  elegida?: string;
  onElegir: (opcion: O) => void;
};

/** Contenido de la hoja de un desplegable largo (marca, modelo): buscador y lista; se elige con un toque. */
export function ListaBuscable<O extends { nombre: string }>({
  titulo,
  subtitulo,
  buscar,
  opciones,
  elegida,
  onElegir,
}: Props<O>) {
  const c = useColores();
  const [busqueda, setBusqueda] = useState('');
  // Sin tildes ni guiones: «citroen» encuentra «Citroën» y «crv», «CR-V».
  const visibles = opciones.filter((o) => clave(o.nombre).includes(clave(busqueda)));

  return (
    <ScrollView
      style={{ backgroundColor: c.surfaceContainerLow }}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets>
      <View style={styles.columna}>
        <View style={styles.margen}>
          <Texto rol="titleLarge" accessibilityRole="header">
            {titulo}
          </Texto>
          {subtitulo && (
            <Texto rol="bodyMedium" color="onSurfaceVariant" style={styles.subtitulo}>
              {subtitulo}
            </Texto>
          )}
          <CampoTexto
            etiqueta={buscar}
            value={busqueda}
            onChangeText={setBusqueda}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
        <View accessibilityRole="radiogroup" style={styles.lista}>
          {visibles.map((o) => {
            const esta = o.nombre === elegida;
            return (
              <Pressable
                key={o.nombre}
                onPress={() => onElegir(o)}
                accessibilityRole="radio"
                accessibilityState={{ selected: esta, checked: esta }}
                accessibilityLabel={o.nombre}
                android_ripple={{ color: c.onSurface + '1F' }}
                style={({ pressed }) => [
                  styles.fila,
                  esta && { backgroundColor: c.secondaryContainer },
                  pressed && !esta && { backgroundColor: c.onSurface + '0F' },
                ]}>
                <Texto rol="bodyLarge" color={esta ? 'onSecondaryContainer' : 'onSurface'} style={styles.nombre}>
                  {o.nombre}
                </Texto>
                {esta && <Icono ios="checkmark" android="check" color="onSecondaryContainer" size={20} />}
              </Pressable>
            );
          })}
        </View>
        <Texto rol="bodyMedium" color="onSurfaceVariant" style={[styles.margen, styles.noEsta]}>
          {T.cocheNoEncontrado(NEGOCIO.telefonoVisible)}
        </Texto>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  contenido: { paddingVertical: espacio.xl, paddingHorizontal: espacio.s, paddingBottom: espacio.xxl },
  columna: { width: '100%', maxWidth: ANCHO_MAXIMO, alignSelf: 'center' },
  margen: { marginHorizontal: espacio.l },
  subtitulo: { marginTop: espacio.xs },
  lista: { marginTop: espacio.m },
  fila: {
    minHeight: TOQUE_MINIMO,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espacio.m,
    paddingVertical: espacio.s,
    paddingHorizontal: espacio.l,
    borderRadius: 12,
  },
  nombre: { flex: 1 },
  noEsta: { marginTop: espacio.l },
});
