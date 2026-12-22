# Lavadero Sepúlveda · app de clientes (Expo)

Migración a React Native con Expo de la antigua app Android en Kotlin (`app-movil`), a la que sustituye.
Esa app ya no está en el repositorio, pero se puede consultar en el historial de Git. Usa el mismo backend Spring Boot, sin cambios.

## Arrancar

```bash
npm install
cp .env.example .env      # y pon la URL de la API en EXPO_PUBLIC_API_URL
npx expo start            # escanea el QR con la cámara del iPhone (Expo Go) o con Expo Go en Android
```

En iPhone la URL de la API debe ser **HTTPS** (producción o un túnel ngrok).
Funciona entera en Expo Go: no usa ningún módulo nativo que pida un development build.

## Comprobar

```bash
npm test                  # lógica y pantallas (Reservar, hoja de la cita, Mis citas)
npm run typecheck
npm run lint
```

## Publicar (EAS Build)

`eas.json` está preparado, pero **no se ha publicado nada**. Antes de la primera publicación:

1. **Logotipo en alta resolución.** El icono (`assets/images/icon.png`) y el de Android
   (`android-icon-foreground.png`) son provisionales: salen del logotipo de 144 px y se ven suaves.
   Hace falta el logotipo en SVG o en PNG de 1024 px o más, para rehacerlos.
2. Cuenta de Expo (`npx eas-cli login`) y, para iOS, cuenta de Apple Developer; para Android, de Google Play.
3. Primera compilación de prueba, instalable sin pasar por las tiendas:
   ```bash
   npx eas-cli build --profile preview --platform android   # APK
   npx eas-cli build --profile preview --platform ios       # requiere registrar los iPhone de prueba
   ```
4. Para las tiendas: `npx eas-cli build --profile production` y `npx eas-cli submit`.

La URL de la API de las compilaciones va en `eas.json` (`build.base.env`), porque `.env` no se sube a EAS.
Identificador en las dos tiendas: `es.lavaderosepulveda.citas` (no se puede cambiar una vez publicado).

## Equivalencias con la app Kotlin

| Kotlin (`app-movil`) | Aquí |
|---|---|
| `FragmentoNuevaCita.kt` | `src/app/(tabs)/reservar/index.tsx` + `src/components/reserva/*` |
| Calendario (`MaterialDatePicker` + `ValidadorDias.kt`) | `src/app/elegir-dia.tsx`, `src/components/Calendario.tsx`, `src/lib/validadorDias.ts` |
| `AdaptadorLavados.kt` | `src/app/tipo-lavado.tsx` |
| `HojaCita.kt` | `src/app/cita/[id].tsx` + `src/lib/hojaCita.ts` |
| `FragmentoListaCitas.kt`, `CitasAdapter.kt` | `src/app/(tabs)/mis-citas/index.tsx`, `src/lib/filasCitas.ts` |
| `ViewModel.kt` | `src/store/reserva.ts`, `src/store/citas.ts` |
| `CitaRepository.kt`, `api/*` | `src/lib/api/*` |
| Room (`database/*`) | `src/lib/db` (expo-sqlite, mismo esquema) |
| `Formatos.kt`, `PlazoBizumTest.kt` | `src/lib/formatos.ts`, `src/lib/plazoBizum.ts` y sus tests |
| Snackbar | `src/components/AvisoInferior.tsx` |
| `res/values` (colores, textos) | `src/theme/colores.ts`, `src/textos/es.ts` |

Diferencias deliberadas:
- Las horas de tarde (si el servidor las ofrece) van en su propio tramo, «Por la tarde».
- «Copiado» se confirma en la propia fila (la hoja taparía un aviso abajo).
- El aviso con «Deshacer» dura 8 s (16 s con lector de pantalla), en vez de 4 s.
- Los números del calendario crecen con la letra del sistema hasta el doble; el resto, sin límite.

## Estructura

- `src/app/` — pantallas (Expo Router): pestañas `reservar/` y `mis-citas/`, y las hojas.
- `src/lib/` — lógica sin interfaz, con tests en `src/lib/__tests__/`.
- `src/__tests__/` — pantallas montadas con servidor y base de datos simulados.
- `src/store/` — estado compartido (zustand).
- `src/theme/` — colores (claro/oscuro) y tipografía, copiados de `app-movil/.../res/values`.
- `src/textos/es.ts` — textos (copia de `strings.xml`).
