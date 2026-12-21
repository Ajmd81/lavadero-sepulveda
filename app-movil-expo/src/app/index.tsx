import { Redirect } from 'expo-router';

/** Al abrir la app se empieza en «Reservar» (como la pestaña inicial de la app Kotlin). */
export default function Inicio() {
  return <Redirect href="/reservar" />;
}
