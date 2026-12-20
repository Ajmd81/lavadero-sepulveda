import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useCitas } from '@/store/citas';
import { useReserva } from '@/store/reserva';

/**
 * Vigila la red (NetworkUtils.kt + vigilante del ViewModel): quita el aviso «Sin conexión» en cuanto vuelve
 * y recarga lo que falló. Al volver la app a primer plano también se comprueba, junto con el estado de las citas.
 */
export function useVigilanteRed() {
  const ponerConexion = useReserva((s) => s.ponerConexion);

  useEffect(() => {
    // isConnected null = aún no se sabe: no se avisa de nada.
    const quitar = NetInfo.addEventListener((estado) => {
      if (estado.isConnected !== null) ponerConexion(estado.isConnected);
    });
    const suscripcion = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        // Al volver a la app, el estado de las citas puede haber cambiado (como mucho una vez por minuto).
        useCitas.getState().sincronizar();
        NetInfo.fetch().then((estado) => {
          if (estado.isConnected !== null) ponerConexion(estado.isConnected);
        });
      }
    });
    return () => {
      quitar();
      suscripcion.remove();
    };
  }, [ponerConexion]);
}
