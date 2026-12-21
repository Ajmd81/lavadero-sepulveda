import { useRouter } from 'expo-router';

import { ListaBuscable } from '@/components/reserva/ListaBuscable';
import { useReserva } from '@/store/reserva';
import { T } from '@/textos/es';

/** Hoja «Elige la marca». */
export default function ElegirMarca() {
  const router = useRouter();
  const marcas = useReserva((s) => s.marcas);
  const marca = useReserva((s) => s.marca);
  const elegirMarca = useReserva((s) => s.elegirMarca);

  return (
    <ListaBuscable
      titulo={T.tituloElegirMarca}
      buscar={T.buscarMarca}
      opciones={marcas}
      elegida={marca?.nombre}
      onElegir={(m) => {
        elegirMarca(m);
        router.back();
      }}
    />
  );
}
