import { useRouter } from 'expo-router';

import { ListaBuscable } from '@/components/reserva/ListaBuscable';
import { useReserva } from '@/store/reserva';
import { T } from '@/textos/es';

/** Hoja «Elige el modelo»: solo los de la marca elegida. */
export default function ElegirModelo() {
  const router = useRouter();
  const marca = useReserva((s) => s.marca);
  const modelo = useReserva((s) => s.modelo);
  const elegirModelo = useReserva((s) => s.elegirModelo);

  return (
    <ListaBuscable
      titulo={T.tituloElegirModelo}
      subtitulo={marca?.nombre}
      buscar={T.buscarModelo}
      opciones={marca?.modelos ?? []}
      elegida={modelo?.nombre}
      onElegir={(m) => {
        elegirModelo(m);
        router.back();
      }}
    />
  );
}
