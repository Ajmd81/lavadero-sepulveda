import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Texto } from '@/components/Texto';
import { espacio, tipo, TOQUE_MINIMO, useColores } from '@/theme';

/** Instancia de TextInput (para enfocar un campo desde la pantalla). */
export type EntradaTexto = ComponentRef<typeof TextInput>;

type Props = Omit<TextInputProps, 'style'> & {
  etiqueta: string;
  ayuda?: string;
  error?: string | null;
  ref?: Ref<EntradaTexto>;
};

/**
 * Campo de texto con la etiqueta encima (siempre visible, también con letra grande),
 * ayuda debajo y, si hay error, el error en su lugar y el borde en rojo.
 */
export function CampoTexto({ etiqueta, ayuda, error, editable = true, ref, onFocus, onBlur, ...props }: Props) {
  const c = useColores();
  const [enfocado, setEnfocado] = useState(false);
  const colorBorde = error ? c.error : enfocado ? c.primary : c.outline;

  return (
    <View style={styles.campo}>
      <Texto rol="bodyMedium" color={error ? 'error' : 'onSurfaceVariant'} style={styles.etiqueta}>
        {etiqueta}
      </Texto>
      <TextInput
        ref={ref}
        editable={editable}
        accessibilityLabel={etiqueta}
        accessibilityHint={error ?? ayuda}
        placeholderTextColor={c.onSurfaceVariant}
        selectionColor={c.primary}
        cursorColor={c.primary}
        onFocus={(e) => {
          setEnfocado(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setEnfocado(false);
          onBlur?.(e);
        }}
        style={[
          tipo.bodyLarge,
          styles.entrada,
          {
            color: editable ? c.onSurface : c.onSurfaceVariant,
            borderColor: colorBorde,
            borderWidth: enfocado || error ? 2 : 1,
            // Con borde de 2 se resta 1 de relleno para que el texto no salte.
            paddingHorizontal: enfocado || error ? espacio.l - 1 : espacio.l,
            backgroundColor: editable ? 'transparent' : c.onSurface + '0A',
          },
        ]}
        {...props}
      />
      {(error || ayuda) && (
        <Texto rol="bodySmall" color={error ? 'error' : 'onSurfaceVariant'} style={styles.ayuda}>
          {error ?? ayuda}
        </Texto>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  campo: { marginTop: espacio.l },
  etiqueta: { marginBottom: espacio.xs },
  entrada: {
    minHeight: TOQUE_MINIMO + 8,
    borderRadius: 4,
    paddingVertical: espacio.m,
  },
  ayuda: { marginTop: espacio.xs, marginHorizontal: espacio.l },
});
