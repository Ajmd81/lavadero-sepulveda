/**
 * Textos de la app (español). Copia de app-movil/app/src/main/res/values/strings.xml:
 * mismas claves, en camelCase; las que llevan datos son funciones.
 */

export const NEGOCIO = {
  telefono: '658527186',
  telefonoVisible: '658 527 186',
  urlPrivacidad: 'https://www.lavaderosepulveda.es/privacidad',
  urlAvisoLegal: 'https://www.lavaderosepulveda.es/aviso-legal',
  urlMapa: 'https://www.google.com/maps/search/?api=1&query=Lavadero+Sep%C3%BAlveda+C%C3%B3rdoba',
  direccionCalle: 'C/ Ingeniero Ruiz de Azua s/n, Local 8',
  direccionReferencia: 'Esquina con C/ Sor Ángela de la Cruz · 14006 Córdoba',
} as const;

export const T = {
  appName: 'Lavadero Sepúlveda',

  // Navegación
  navReservar: 'Reservar',
  navMisCitas: 'Mis citas',
  tituloReservar: 'Nueva cita',
  tituloMisCitas: 'Mis citas',

  // Formulario de reserva (orden: día y hora, coche, datos)
  horarioApertura:
    'Lunes a miércoles, de 8:00 a 14:00 y de 17:00 a 20:00\nJueves y viernes, de 8:00 a 14:00\nSábados, de 9:00 a 13:30 · Domingos, cerrado',
  seccionDiaHora: 'Día y hora',
  seccionTuCoche: 'Tu coche',
  seccionTusDatos: 'Tus datos',
  campoNombre: 'Tu nombre',
  campoTelefono: 'Teléfono',
  ayudaTelefono: 'Te llamaremos solo si hay algún cambio',
  campoEmail: 'Email (opcional)',
  ayudaEmail: 'Para enviarte la confirmación de la cita',
  campoMarca: 'Marca',
  campoModelo: 'Modelo',
  ayudaModeloSinMarca: 'Elige primero la marca',
  ayudaCochesCargando: 'Cargando marcas y modelos…',
  tituloElegirMarca: 'Elige la marca',
  tituloElegirModelo: 'Elige el modelo',
  buscarMarca: 'Buscar marca',
  buscarModelo: 'Buscar modelo',
  cocheNoEncontrado: (telefono: string) => `¿No encuentras tu coche? Llámanos al ${telefono} y te damos cita.`,
  errorCochesNoCargados: 'No se pudieron cargar las marcas. Toca para reintentar.',
  campoTipoLavado: 'Tipo de lavado',
  ayudaTipoLavado: 'El precio depende del tamaño del coche',
  ayudaTipoSinCoche: 'Elige primero la marca y el modelo',
  ayudaTipoCargando: 'Buscando los lavados de tu coche…',
  lavadosPropios: (coche: string) => `Para tu ${coche}`,
  lavadosGenerales: 'Para cualquier coche',
  errorLavadosNoCargados: 'No se pudieron cargar los lavados de tu coche. Toca para reintentar.',

  // Qué incluye cada servicio (textos de la web)
  descLavadoCompleto: 'Exterior e interior: aspirado profundo, salpicadero, marcos y cristales',
  descLavadoExterior: 'Carrocería, llantas, marcos y cristales por fuera',
  descLavadoInterior: 'Aspirado, salpicadero, paneles, marcos y cristales por dentro',
  descOzono: 'Desinfecta el habitáculo y quita olores, sin químicos',
  descEncerado: 'Cera a mano que protege la pintura y le da brillo',
  descTapiceria: 'Quita manchas y malos olores. Solo de lunes a jueves',

  campoFecha: 'Día',
  campoHora: 'Hora',
  ayudaHoraSinFecha: 'Elige primero el día',
  ayudaHoraCargando: 'Buscando horas libres…',
  ayudaHoraDisponibles: (n: number) => (n === 1 ? 'Queda 1 hora libre este día' : `${n} horas libres este día`),
  horasManana: 'Por la mañana',
  horasMediodia: 'A mediodía',
  /** Lunes a miércoles (en app-movil no existía: esas horas caían en «A mediodía»). */
  horasTarde: 'Por la tarde',
  errorHoraSinHuecos: 'No quedan horas libres ese día. Prueba con otro.',
  errorHoraNoCargada: 'No se pudieron cargar las horas libres.',
  tituloElegirFecha: 'Elige el día',
  opcionLavado: (nombre: string, precio: string) => `${nombre} · ${precio}`,
  avisoPrivacidad: 'Usaremos tus datos solo para gestionar esta cita.',
  enlacePrivacidad: 'Política de privacidad',
  accionAbrirPrivacidad: 'abrir la política de privacidad',
  botonReservar: 'Reservar cita',
  botonReservando: 'Reservando…',

  // Resumen antes de reservar: el depósito se dice ANTES de pulsar el botón
  resumenSinTipo: 'Para confirmar la cita se paga el 50 % del servicio por Bizum en las 24 horas siguientes.',
  resumenDeposito: (importe: string) => `Para confirmarla pagarás ${importe} por Bizum en las 24 horas siguientes.`,
  resumenDepositoAntesCita: (importe: string) =>
    `Para confirmarla pagarás ${importe} por Bizum antes de la hora de la cita.`,
  resumenPreciosSinConfirmar: 'Estos precios pueden no estar al día: no hemos podido consultar los del lavadero.',

  // Validación
  errorNombreVacio: 'Escribe tu nombre',
  errorNombreCorto: 'Escribe tu nombre completo',
  errorNombreFormato: 'Usa solo letras, espacios, puntos o guiones',
  errorTelefonoVacio: 'Escribe un teléfono de contacto',
  errorTelefonoFormato: 'Debe tener 9 cifras y empezar por 6, 7, 8 o 9',
  errorEmailFormato: 'Este email no parece correcto',
  errorMarcaVacia: 'Elige la marca',
  errorModeloVacio: 'Elige el modelo',
  errorModeloFormato: 'Usa solo letras, números, espacios, puntos o guiones',
  errorTipoVacio: 'Elige el tipo de lavado',
  errorFechaVacia: 'Elige el día',
  errorHoraVacia: 'Elige la hora',

  // Hoja de la cita: confirmación tras reservar y detalle en «Mis citas»
  exitoTitulo: '¡Cita reservada!',
  exitoTituloPendiente: '¡Hora reservada!',
  citaCuando: (dia: string, hora: string) => `${dia} a las ${hora}`,
  exitoEmail: (email: string) => `Te hemos enviado la confirmación a ${email}.`,
  pagoTitulo: 'Falta confirmarla con un Bizum',
  pagoExplicacion:
    'Haz un Bizum del 50 % del servicio en las próximas 24 horas. Si no lo recibimos, la reserva podría cancelarse.',
  pagoExplicacionPlazo: (momento: string) =>
    `Haz un Bizum del 50 % del servicio antes de ${momento}. Si no lo recibimos, la reserva podría cancelarse.`,
  pagoImporte: 'Importe',
  pagoNumero: 'Bizum al',
  pagoConceptoEtiqueta: 'Concepto',
  pagoConceptoAyuda: 'Escríbelo tal cual para que identifiquemos tu pago',
  pagoConcepto: (id: number) => `Reserva ${id}`,
  accionCopiar: (que: string) => `Copiar ${que}`,
  copiado: 'Copiado',
  botonVerMisCitas: 'Ver mis citas',
  botonHecho: 'Hecho',
  botonLoHareLuego: 'Lo haré luego',
  dondeTitulo: 'Dónde',
  botonComoLlegar: 'Cómo llegar',
  botonReintentar: 'Reintentar',
  botonElegirOtraHora: 'Elegir otra hora',

  // Errores
  sinConexionTitulo: 'Sin conexión',
  sinConexionReservar: 'Necesitas conexión a internet para reservar. Tus datos siguen aquí.',
  errorNoEnviada: 'No se pudo enviar la reserva. Tus datos siguen aquí; inténtalo de nuevo.',
  errorHoraOcupada: 'Alguien acaba de reservar esa hora. Elige otra.',
  errorDemasiadosIntentos: 'Has hecho varios intentos seguidos. Espera un par de minutos y vuelve a probar.',
  errorServidor: (telefono: string) =>
    `El sistema de reservas no responde ahora mismo. Inténtalo en unos minutos o llámanos al ${telefono}.`,
  errorDatos: (detalle: string) => `Revisa los datos: ${detalle}`,
  errorReservaTitulo: 'No se ha reservado',

  // Mis citas
  cabeceraHoy: 'Hoy',
  cabeceraManana: 'Mañana',
  cabeceraPasadas: 'Citas pasadas',
  estadoPendiente: 'Pendiente de pago',
  estadoPagoEnviado: 'Bizum anotado',
  estadoConfirmada: 'Confirmada',
  estadoEnProceso: 'Lavando ahora',
  estadoCompletada: 'Terminada',
  estadoNoPresentado: 'No presentada',
  estadoCancelada: 'Cancelada',
  estadoSinComprobar: 'No se pudo comprobar el estado con el lavadero. Se muestra el último conocido.',
  itemPagoPendiente: (importe: string) => `Falta el Bizum de ${importe} · toca para ver cómo`,
  itemPagoPendientePlazo: (importe: string, momento: string) => `Bizum de ${importe} antes de ${momento}`,
  vacioTitulo: 'Aún no tienes citas',
  vacioMensaje: 'Las citas que reserves desde este móvil aparecerán aquí.',
  botonReservarUnaCita: 'Reservar una cita',
  detalleEstadoLocal: 'Este es el estado de cuando reservaste: aún no se ha podido comprobar con el lavadero.',
  detalleComprobado: (momento: string) => `Estado comprobado con el lavadero ${momento}.`,
  detallePagoEnviado:
    'Has anotado que ya hiciste el Bizum. Cuando el lavadero lo registre, la cita pasará a «Confirmada».',
  detallePagoRecibido: 'El lavadero ha recibido tu Bizum.',
  detalleCancelada: (telefono: string) =>
    `El lavadero ha cancelado esta cita. Si crees que es un error, llámanos al ${telefono}.`,
  detalleCambiar: (telefono: string) => `Para cancelar o cambiar la cita, llámanos al ${telefono}.`,
  botonLlamar: 'Llamar al lavadero',
  botonBizumHecho: 'Ya he hecho el Bizum',
  botonRepetir: 'Reservar otra igual',
  botonQuitarLista: 'Quitar de mi lista',
  botonCerrar: 'Cerrar',
  citaQuitada: 'Cita quitada de tu lista. No se ha cancelado en el lavadero.',
  bizumMarcado: 'Bizum anotado. La cita pasará a «Confirmada» cuando el lavadero lo registre.',
  botonDeshacer: 'Deshacer',
  accionVerDetalle: 'ver detalles',

  // Información legal
  enlaceInfoLegal: 'Aviso legal, privacidad y licencias',
  tituloInfoLegal: 'Información legal',
  infoSinRastreo:
    'Esta app no usa cookies, publicidad ni analítica. Tus citas se guardan en este móvil y se borran al desinstalarla.',
  infoAvisoLegal: 'Aviso legal',
  infoAvisoLegalAyuda: 'Quién es el titular del lavadero y cómo contactar',
  infoPrivacidad: 'Política de privacidad',
  infoPrivacidadAyuda: 'Qué datos usamos, para qué y tus derechos',
  infoLicencias: 'Licencias de código abierto',
  infoLicenciasAyuda: 'Bibliotecas de terceros que usa la app',
  infoVersion: (version: string) => `Versión ${version}`,
  accionAbrirWeb: 'se abre en el navegador',
  licenciasIntro: (n: number) =>
    `Esta app está hecha con ${n} bibliotecas de código abierto. Estas son, con su licencia y sus autores.`,
  licenciasTextos: 'Textos de las licencias',
  licenciaSinTexto: (id: string) => `Texto completo en spdx.org/licenses/${id}`,
} as const;
