import { StyleSheet, View } from 'react-native';

import { Texto } from '@/components/Texto';
import { etiquetaLavado, type OpcionLavado } from '@/lib/catalogo';
import { fechaLargaMayuscula, precio } from '@/lib/formatos';
import { citaAntesDelPlazo } from '@/lib/plazoBizum';
import { T } from '@/textos/es';
import { espacio, useColores } from '@/theme';

type Props = {
  fecha: string | null;
  hora: string | null;
  tipo: OpcionLavado | null;
  catalogoLocal: boolean;
};

/**
 * Resumen sobre el botón: cuándo, el lavado elegido y lo que se pagará por Bizum (y hasta cuándo).
 * El depósito se dice ANTES de pulsar «Reservar cita».
 */
export function ResumenReserva({ fecha, hora, tipo, catalogoLocal }: Props) {
  const c = useColores();
  let pago: string = T.resumenSinTipo;
  if (tipo) {
    const deposito = precio(tipo.precio / 2);
    // Si la cita es dentro de menos de 24 horas, el Bizum tiene que llegar antes de ella.
    const antesDeLaCita = !!fecha && !!hora && citaAntesDelPlazo(fecha, hora);
    pago = antesDeLaCita ? T.resumenDepositoAntesCita(deposito) : T.resumenDeposito(deposito);
  }

  return (
    <View style={[styles.tarjeta, { backgroundColor: c.surfaceContainerHighest }]} accessible>
      {fecha && hora && <Texto rol="titleMedium">{T.citaCuando(fechaLargaMayuscula(fecha), hora)}</Texto>}
      {tipo && <Texto rol="bodyLarge">{etiquetaLavado(tipo)}</Texto>}
      <Texto rol="bodyMedium" color="onSurfaceVariant" style={(fecha && hora) || tipo ? styles.separado : undefined}>
        {pago}
      </Texto>
      {catalogoLocal && (
        <Texto rol="bodySmall" color="tertiary" style={styles.separado}>
          {T.resumenPreciosSinConfirmar}
        </Texto>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: { marginTop: espacio.xl, padding: espacio.l, borderRadius: 12, gap: 2 },
  separado: { marginTop: espacio.s },
});
