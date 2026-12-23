import api from '../services/api';

/**
 * WhatsApp al cliente cuando su cita pasa a COMPLETADA.
 *
 * Abre WhatsApp (app o WhatsApp Web) con el mensaje ya escrito para el
 * teléfono de la cita; solo queda pulsar "Enviar".
 *
 * IMPORTANTE (bloqueo de ventanas emergentes): el navegador solo deja abrir
 * pestañas en el mismo clic. Por eso se abre la pestaña en blanco ANTES de
 * llamar al backend (abrirVentanaWhatsapp) y se rellena después
 * (enviarWhatsappCompletada). Si falla el cambio de estado, se cierra.
 */

// Enlace de reseñas: página propia /resena (vista previa en español en WhatsApp),
// que redirige a Google. El enlace de Google se configura en Railway (APP_RESENAS_GOOGLE_URL).
// Opcional: sobrescribir con VITE_ENLACE_RESENAS en Vercel.
export const ENLACE_RESENAS =
  import.meta.env.VITE_ENLACE_RESENAS || 'https://www.lavaderosepulveda.es/resena';

const PREFIJO_PAIS = '34';

// Catálogo { Marca: [{id, name}] } cacheado: se pide una sola vez
let catalogoPromesa = null;
const cargarCatalogo = () => {
  if (!catalogoPromesa) {
    catalogoPromesa = api
      .get('/vehicle/brands-models')
      .then((res) => res.data || {})
      .catch(() => {
        catalogoPromesa = null; // reintentar la próxima vez
        return {};
      });
  }
  return catalogoPromesa;
};

/** "658 52 71 86" → "34658527186"; "+34 658..." / "0034 658..." → "34658..." */
export const normalizarTelefono = (telefono) => {
  let digitos = String(telefono || '').replace(/\D/g, '');
  if (digitos.startsWith('00')) digitos = digitos.slice(2);
  if (digitos.length === 9) digitos = PREFIJO_PAIS + digitos;
  return digitos.length >= 11 ? digitos : null;
};

/** La cita solo guarda el modelo: busca la marca en el catálogo. Devuelve "Marca Modelo". */
const vehiculoCompleto = async (modeloVehiculo) => {
  const modelo = String(modeloVehiculo || '').trim();
  if (!modelo) return 'vehículo';
  const catalogo = await cargarCatalogo();
  const buscado = modelo.toLowerCase();
  for (const [marca, modelos] of Object.entries(catalogo)) {
    if ((modelos || []).some((m) => String(m.name).toLowerCase() === buscado)) {
      // Evitar "Seat Seat Ibiza" si el modelo ya incluye la marca
      return buscado.startsWith(marca.toLowerCase()) ? modelo : `${marca} ${modelo}`;
    }
  }
  return modelo; // modelo antiguo fuera del catálogo
};

export const construirMensaje = (nombre, vehiculo) =>
  `Estimado/a cliente/a ${String(nombre || '').trim()} ya tiene su vehículo ${vehiculo} terminado, ` +
  'esperemos que haya sido de su agrado la experiencia y le pediríamos que nos dejase una reseña ' +
  `en el siguiente enlace ${ENLACE_RESENAS}`;

/** Llamar DENTRO del clic, antes de cualquier await. */
export const abrirVentanaWhatsapp = () => {
  try {
    return window.open('', '_blank');
  } catch {
    return null;
  }
};

/** Cerrar la pestaña si no se llega a enviar (error al cambiar el estado). */
export const cerrarVentanaWhatsapp = (ventana) => {
  try {
    if (ventana && !ventana.closed) ventana.close();
  } catch {
    // nada
  }
};

/**
 * Rellena la pestaña abierta con el chat de WhatsApp del cliente.
 * Devuelve false si el teléfono no es válido (y cierra la pestaña).
 */
export const enviarWhatsappCompletada = async (cita, ventana) => {
  const telefono = normalizarTelefono(cita?.telefono);
  if (!telefono) {
    cerrarVentanaWhatsapp(ventana);
    return false;
  }
  const vehiculo = await vehiculoCompleto(cita.modeloVehiculo);
  const url = `https://wa.me/${telefono}?text=${encodeURIComponent(construirMensaje(cita.nombre, vehiculo))}`;

  if (ventana && !ventana.closed) {
    ventana.location.href = url;
  } else {
    // El navegador bloqueó la pestaña: abrir en la misma
    window.location.href = url;
  }
  return true;
};
