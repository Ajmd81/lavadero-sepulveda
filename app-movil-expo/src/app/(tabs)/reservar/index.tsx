import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Alert, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Boton } from '@/components/Boton';
import { Texto } from '@/components/Texto';
import { AvisoSinConexion } from '@/components/reserva/AvisoSinConexion';
import { CampoSelector } from '@/components/reserva/CampoSelector';
import { CampoTexto, type EntradaTexto } from '@/components/reserva/CampoTexto';
import { ResumenReserva } from '@/components/reserva/ResumenReserva';
import { SelectorHoras } from '@/components/reserva/SelectorHoras';
import { etiquetaLavado } from '@/lib/catalogo';
import { textoCoche } from '@/lib/coches';
import { fechaLargaMayuscula, normalizarTelefono } from '@/lib/formatos';
import {
  LONGITUD,
  primerError,
  validarReserva,
  type CampoReserva,
  type ErroresReserva,
} from '@/lib/validacionReserva';
import { useCitas } from '@/store/citas';
import { useReserva, type DatosCliente, type EstadoLavados, type EstadoReserva } from '@/store/reserva';
import { NEGOCIO, T } from '@/textos/es';
import { ANCHO_MAXIMO, espacio, TOQUE_MINIMO, useColores } from '@/theme';

const DESPLEGABLE = { ios: 'chevron.down', android: 'arrow_drop_down' } as const;

const AYUDA_TIPO: Record<EstadoLavados['tipo'], string> = {
  sinCoche: T.ayudaTipoSinCoche,
  cargando: T.ayudaTipoCargando,
  disponibles: T.ayudaTipoLavado,
  error: T.ayudaTipoLavado,
};

/** Nueva cita (FragmentoNuevaCita.kt). Orden: día y hora, coche, datos. */
export default function Reservar() {
  const router = useRouter();
  const c = useColores();
  const s = useReserva();

  // Al abrir, con los datos de la última reserva si ya han llegado (los que lleguen luego, por suscripción).
  const inicial = useReserva.getState().rellenar;
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [telefono, setTelefono] = useState(inicial?.telefono ?? '');
  const [email, setEmail] = useState(inicial?.email ?? '');
  const [errores, setErrores] = useState<ErroresReserva>({});

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  /** Posición de cada campo dentro del contenido, para ir al primer error. */
  const posiciones = useRef<Partial<Record<CampoReserva, number>>>({});
  const refNombre = useRef<EntradaTexto>(null);
  const refTelefono = useRef<EntradaTexto>(null);
  const refEmail = useRef<EntradaTexto>(null);
  const enviando = s.estadoReserva.tipo === 'enviando';

  // El lavado solo vale si se sabe que es de los del coche elegido.
  const tipo = s.estadoLavados.tipo === 'disponibles' ? s.tipo : null;

  // Un error de lo que se elige en una hoja (día, hora, coche, lavado) desaparece en cuanto se elige algo.
  const errorFecha = s.fecha ? null : errores.fecha;
  const errorHora = s.hora ? null : errores.hora;
  const errorMarca = s.marca ? null : errores.marca;
  const errorModelo = s.modelo ? null : errores.modelo;
  const errorTipo = tipo ? null : errores.tipo;

  function guardarPosicion(campo: CampoReserva, y: number) {
    posiciones.current[campo] = y;
  }
  function quitarError(campo: CampoReserva) {
    setErrores((e) => (e[campo] ? { ...e, [campo]: undefined } : e));
  }
  function irA(campo: CampoReserva) {
    scroll.current?.scrollTo({ y: Math.max(0, (posiciones.current[campo] ?? 0) - 32), animated: true });
  }
  function enfocar(campo: CampoReserva) {
    const refs: Partial<Record<CampoReserva, typeof refNombre>> = {
      nombre: refNombre,
      telefono: refTelefono,
      email: refEmail,
    };
    refs[campo]?.current?.focus();
  }

  // Datos de la última reserva (o de «Reservar otra igual»), cuando llegan con la pantalla abierta.
  useEffect(() => {
    const aplicar = (datos: DatosCliente) => {
      const poner = (valor: string, set: (f: (actual: string) => string) => void) =>
        set((actual) => (datos.sobrescribir || !actual.trim() ? valor : actual));
      poner(datos.nombre, setNombre);
      poner(datos.telefono, setTelefono);
      poner(datos.email, setEmail);
      if (datos.sobrescribir) scroll.current?.scrollTo({ y: 0, animated: true });
      useReserva.getState().rellenoAplicado();
    };
    // El de antes de abrir ya está en los campos (useState inicial).
    if (useReserva.getState().rellenar) useReserva.getState().rellenoAplicado();
    return useReserva.subscribe((estado, anterior) => {
      if (estado.rellenar && estado.rellenar !== anterior.rellenar) aplicar(estado.rellenar);
    });
  }, []);

  async function enviar() {
    const valores = {
      fecha: s.fecha,
      hora: s.hora,
      tipoElegido: !!tipo,
      marcaElegida: !!s.marca,
      modelo: s.marca && s.modelo ? textoCoche(s.marca.nombre, s.modelo.nombre) : '',
      nombre: nombre.trim(),
      telefono: normalizarTelefono(telefono),
      email: email.trim(),
    };
    const nuevos = validarReserva(valores);
    setErrores(nuevos);
    const campo = primerError(nuevos);
    if (campo) {
      irA(campo);
      enfocar(campo);
      AccessibilityInfo.announceForAccessibility(nuevos[campo] ?? '');
      return;
    }
    const resultado = await s.reservar(valores);
    if (resultado.tipo === 'reservada') {
      setErrores({});
      s.limpiarSeleccion();
      useCitas.getState().cargar();
      scroll.current?.scrollTo({ y: 0, animated: false });
      router.push({ pathname: '/cita/[id]', params: { id: String(resultado.cita.id), modo: 'confirmacion' } });
    } else if (resultado.tipo === 'fallida') {
      mostrarFallo(resultado);
    }
    s.resultadoMostrado();
  }

  function mostrarFallo(estado: Extract<EstadoReserva, { tipo: 'fallida' }>) {
    const titulo = estado.sinConexion ? T.sinConexionTitulo : T.errorReservaTitulo;
    const llamar = { text: T.botonLlamar, onPress: llamarAlLavadero };
    const cerrar = { text: T.botonCerrar, style: 'cancel' as const };
    const botones =
      estado.codigo === 409
        ? // La hora se ha ocupado: las horas libres ya se están recargando; llevar allí.
          [llamar, { text: T.botonElegirOtraHora, onPress: () => irA('hora') }]
        : estado.codigo === 429
          ? // Demasiados intentos: reintentar ahora no serviría.
            [llamar, cerrar]
          : [llamar, cerrar, { text: T.botonReintentar, onPress: enviar }];
    Alert.alert(titulo, estado.mensaje, botones, { cancelable: true });
  }

  return (
    <ScrollView
      ref={scroll}
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.contenido}>
      <View style={styles.columna}>
        {!s.hayConexion && <AvisoSinConexion titulo={T.sinConexionTitulo} mensaje={T.sinConexionReservar} />}

        {/* Día y hora */}
        <Texto rol="seccion" color="primary" accessibilityRole="header">
          {T.seccionDiaHora}
        </Texto>
        <Texto rol="bodyMedium" color="onSurfaceVariant" style={styles.horario}>
          {T.horarioApertura}
        </Texto>
        <View onLayout={(e) => guardarPosicion('fecha', e.nativeEvent.layout.y)}>
          <CampoSelector
            etiqueta={T.campoFecha}
            valor={s.fecha ? fechaLargaMayuscula(s.fecha) : null}
            error={errorFecha}
            icono={{ ios: 'calendar', android: 'calendar_month' }}
            accion={T.tituloElegirFecha}
            disabled={enviando}
            onPress={() => router.push('/elegir-dia')}
          />
        </View>
        <View onLayout={(e) => guardarPosicion('hora', e.nativeEvent.layout.y)}>
          <SelectorHoras
            estado={s.estadoHoras}
            seleccion={s.hora}
            error={errorHora ?? null}
            disabled={enviando}
            onElegir={s.elegirHora}
            onReintentar={s.cargarHoras}
          />
        </View>

        {/* Tu coche */}
        <Texto rol="seccion" color="primary" accessibilityRole="header" style={styles.seccion}>
          {T.seccionTuCoche}
        </Texto>
        <View onLayout={(e) => guardarPosicion('marca', e.nativeEvent.layout.y)}>
          <CampoSelector
            etiqueta={T.campoMarca}
            valor={s.marca?.nombre ?? null}
            ayuda={s.estadoCoches === 'cargando' ? T.ayudaCochesCargando : undefined}
            error={s.estadoCoches === 'error' ? T.errorCochesNoCargados : errorMarca}
            icono={DESPLEGABLE}
            accion={T.tituloElegirMarca}
            disabled={enviando || s.estadoCoches === 'cargando'}
            onPress={() => (s.estadoCoches === 'error' ? s.cargarCoches() : router.push('/elegir-marca'))}
          />
        </View>
        <View onLayout={(e) => guardarPosicion('modelo', e.nativeEvent.layout.y)}>
          <CampoSelector
            etiqueta={T.campoModelo}
            valor={s.modelo?.nombre ?? null}
            ayuda={s.marca ? undefined : T.ayudaModeloSinMarca}
            error={errorModelo}
            icono={DESPLEGABLE}
            accion={T.tituloElegirModelo}
            disabled={enviando || !s.marca}
            onPress={() => router.push('/elegir-modelo')}
          />
        </View>
        <View onLayout={(e) => guardarPosicion('tipo', e.nativeEvent.layout.y)}>
          <CampoSelector
            etiqueta={T.campoTipoLavado}
            valor={tipo ? etiquetaLavado(tipo) : null}
            ayuda={AYUDA_TIPO[s.estadoLavados.tipo]}
            error={s.estadoLavados.tipo === 'error' ? T.errorLavadosNoCargados : errorTipo}
            icono={DESPLEGABLE}
            accion={T.errorTipoVacio}
            disabled={
              enviando ||
              s.opciones.length === 0 ||
              s.estadoLavados.tipo === 'sinCoche' ||
              s.estadoLavados.tipo === 'cargando'
            }
            onPress={() => (s.estadoLavados.tipo === 'error' ? s.cargarLavados() : router.push('/tipo-lavado'))}
          />
        </View>

        {/* Tus datos */}
        <Texto rol="seccion" color="primary" accessibilityRole="header" style={styles.seccion}>
          {T.seccionTusDatos}
        </Texto>
        <View onLayout={(e) => guardarPosicion('nombre', e.nativeEvent.layout.y)}>
          <CampoTexto
            ref={refNombre}
            etiqueta={T.campoNombre}
            error={errores.nombre}
            value={nombre}
            onChangeText={(t) => {
              setNombre(t);
              quitarError('nombre');
            }}
            editable={!enviando}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            maxLength={LONGITUD.nombre}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => refTelefono.current?.focus()}
          />
        </View>
        <View onLayout={(e) => guardarPosicion('telefono', e.nativeEvent.layout.y)}>
          <CampoTexto
            ref={refTelefono}
            etiqueta={T.campoTelefono}
            ayuda={T.ayudaTelefono}
            error={errores.telefono}
            value={telefono}
            onChangeText={(t) => {
              setTelefono(t);
              quitarError('telefono');
            }}
            editable={!enviando}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={LONGITUD.telefono}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => refEmail.current?.focus()}
          />
        </View>
        <View onLayout={(e) => guardarPosicion('email', e.nativeEvent.layout.y)}>
          <CampoTexto
            ref={refEmail}
            etiqueta={T.campoEmail}
            ayuda={T.ayudaEmail}
            error={errores.email}
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              quitarError('email');
            }}
            editable={!enviando}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            maxLength={LONGITUD.email}
            returnKeyType="done"
          />
        </View>

        <ResumenReserva fecha={s.fecha} hora={s.hora} tipo={tipo} catalogoLocal={s.catalogoLocal} />

        {/* Toda la fila abre la política (no solo las palabras del enlace). */}
        <Pressable
          onPress={() => WebBrowser.openBrowserAsync(NEGOCIO.urlPrivacidad)}
          accessibilityRole="link"
          accessibilityLabel={`${T.avisoPrivacidad} ${T.enlacePrivacidad}`}
          accessibilityHint={T.accionAbrirPrivacidad}
          style={({ pressed }) => [styles.privacidad, pressed && { opacity: 0.6 }]}>
          <Texto rol="bodySmall" color="onSurfaceVariant">
            {T.avisoPrivacidad}{' '}
            <Texto rol="bodySmall" color="primary" style={styles.enlace}>
              {T.enlacePrivacidad}
            </Texto>
          </Texto>
        </Pressable>

        <Boton texto={enviando ? T.botonReservando : T.botonReservar} disabled={enviando} onPress={enviar} />

        <Pressable
          onPress={() => router.push('/informacion')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.infoLegal, pressed && { opacity: 0.6 }]}>
          <Texto rol="bodySmall" color="onSurfaceVariant" style={styles.enlace}>
            {T.enlaceInfoLegal}
          </Texto>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function llamarAlLavadero() {
  Linking.openURL(`tel:${NEGOCIO.telefono}`).catch(() => {
    // Sin app de teléfono (iPad, simulador): no hay nada más que hacer.
  });
}

const styles = StyleSheet.create({
  contenido: { padding: espacio.l, paddingBottom: espacio.xxl },
  columna: { width: '100%', maxWidth: ANCHO_MAXIMO, alignSelf: 'center' },
  horario: { marginTop: espacio.xs },
  seccion: { marginTop: espacio.xxl },
  privacidad: { minHeight: TOQUE_MINIMO, justifyContent: 'center', marginVertical: espacio.s },
  enlace: { textDecorationLine: 'underline' },
  infoLegal: { minHeight: TOQUE_MINIMO, alignItems: 'center', justifyContent: 'center', marginTop: espacio.l },
});
