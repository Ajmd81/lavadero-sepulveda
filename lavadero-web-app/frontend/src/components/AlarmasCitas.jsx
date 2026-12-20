import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { BellRing, Phone, Play, UserX, Clock, Loader2, CheckCircle } from 'lucide-react';
import citaService from '../services/citaService';
import { leerAjustesAviso, reproducirTono, detenerTono, segundosRepeticion } from '../utils/tonosAviso';
import { abrirVentanaWhatsapp, cerrarVentanaWhatsapp, enviarWhatsappCompletada } from '../utils/whatsappCompletada';

/**
 * Alarmas de citas (activas en todas las páginas del panel mientras esté abierto).
 *
 * 1) LLEGADA — si la cita sigue PENDIENTE o CONFIRMADA:
 *      · A la hora de la cita: "¿Ha llegado el cliente?"
 *          Sí → EN_PROCESO · Todavía no → se repite a los 15 minutos
 *      · 15 min después, si sigue sin marcarse:
 *          Sí → EN_PROCESO · No → NO_PRESENTADO (pasados 15 minutos sin presentarse, la cita se anula)
 *
 * 2) FIN — después de marcarla EN_PROCESO:
 *        · Lavados: a los 45 minutos
 *        · Limpiezas de tapicería: a las 3 horas
 *      "¿Ha terminado el lavado?"
 *        · Sí → COMPLETADA
 *        · Todavía no → se vuelve a preguntar 15 min después
 *
 * Los avisos no se pueden cerrar sin contestar.
 */

const MINUTOS_LLEGADA = 15;
const MINUTOS_LAVADO = 45;
const MINUTOS_TAPICERIA = 180;
const MINUTOS_POSPONER_FIN = 15;
const ESTADOS_EN_ESPERA = ['PENDIENTE', 'CONFIRMADA'];

// "LAVADO_COMPLETO_TURISMO" → "Lavado completo turismo"
const nombreServicio = (tipo) => {
  if (!tipo) return '';
  const texto = String(tipo).replace(/_/g, ' ').toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

// Tiempo hasta preguntar si ha terminado: las tapicerías (TAPICERIA_*) tardan mucho más
const esTapiceria = (tipo) => String(tipo || '').startsWith('TAPICERIA');
const minutosHastaFin = (cita) => (esTapiceria(cita.tipoLavado) ? MINUTOS_TAPICERIA : MINUTOS_LAVADO);

// "120" → "2 horas", "45" → "45 minutos"
const textoDuracion = (minutos) =>
  minutos % 60 === 0 ? `${minutos / 60} hora${minutos === 60 ? '' : 's'}` : `${minutos} minutos`;

// "HH:mm" de hoy → Date
const horaDeHoy = (ahora, hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  const fecha = new Date(ahora);
  fecha.setHours(h, m, 0, 0);
  return fecha;
};

// Respuestas "Todavía no", por día:
//   · aviso de fin:     { [idCita]: timestamp hasta el que se pospone }
//   · aviso de llegada: { ["llegada-" + idCita]: true }  (se repite a los 15 minutos)
const claveDia = (hoy) => `alarmas-fin-lavado-${hoy}`;

const leerPospuestas = (hoy) => {
  try {
    return JSON.parse(localStorage.getItem(claveDia(hoy)) || '{}');
  } catch {
    return {};
  }
};

const guardarPospuestas = (hoy, pospuestas) => {
  try {
    localStorage.setItem(claveDia(hoy), JSON.stringify(pospuestas));
  } catch {
    // sin almacenamiento: funciona igual, solo que al recargar vuelve a preguntar
  }
};

const notificarEscritorio = (titulo, cuerpo) => {
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(titulo, { body: cuerpo, tag: `${titulo}-${cuerpo}`, requireInteraction: true });
    }
  } catch {
    // notificaciones no disponibles
  }
};

const AlarmasCitas = () => {
  const queryClient = useQueryClient();
  const [ahora, setAhora] = useState(() => new Date());
  const [pospuestas, setPospuestas] = useState(() => leerPospuestas(format(new Date(), 'yyyy-MM-dd')));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const avisadas = useRef(new Set());

  const hoy = format(ahora, 'yyyy-MM-dd');

  // Reloj: comprueba las alarmas cada 15 segundos
  useEffect(() => {
    const intervalo = setInterval(() => setAhora(new Date()), 15 * 1000);
    return () => clearInterval(intervalo);
  }, []);

  // Al cambiar de día se cargan las posposiciones del nuevo día
  useEffect(() => {
    setPospuestas(leerPospuestas(hoy));
  }, [hoy]);

  // Pedir permiso de notificaciones de escritorio con el primer clic en el panel
  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'default') return;
    const pedir = () => Notification.requestPermission().catch(() => {});
    window.addEventListener('click', pedir, { once: true });
    return () => window.removeEventListener('click', pedir);
  }, []);

  const citasHoyQuery = useQuery({
    queryKey: ['citas-hoy-alarmas'],
    queryFn: () => citaService.getHoy(),
    refetchInterval: 60 * 1000,
  });

  const citasHoy = useMemo(
    () => (Array.isArray(citasHoyQuery.data?.data) ? citasHoyQuery.data.data : []),
    [citasHoyQuery.data]
  );

  // Alarmas que tocan ahora, de la más antigua a la más reciente
  const alarmas = useMemo(() => {
    const lista = [];
    citasHoy.forEach((cita) => {
      if (cita.fecha !== hoy || !cita.hora) return;

      if (ESTADOS_EN_ESPERA.includes(cita.estado)) {
        const horaCita = horaDeHoy(ahora, cita.hora);
        const limite = new Date(horaCita);
        limite.setMinutes(limite.getMinutes() + MINUTOS_LLEGADA);

        if (ahora >= limite) {
          // 15 min sin marcar la llegada: último aviso, con la opción de NO PRESENTADO
          lista.push({ cita, tipo: 'llegada-final', vence: limite });
        } else if (ahora >= horaCita && !pospuestas[`llegada-${cita.id}`]) {
          // A la hora de la cita
          lista.push({ cita, tipo: 'llegada', vence: horaCita });
        }
      } else if (cita.estado === 'EN_PROCESO') {
        // 45 min (lavados) o 3 h (tapicerías) desde que se marcó la llegada
        // (si no consta, desde la hora de la cita)
        const vence = horaDeHoy(ahora, cita.horaInicio || cita.hora);
        vence.setMinutes(vence.getMinutes() + minutosHastaFin(cita));
        const pospuestaHasta = Number(pospuestas[cita.id]) || 0;
        if (ahora >= vence && ahora.getTime() >= pospuestaHasta) lista.push({ cita, tipo: 'fin', vence });
      }
    });
    return lista.sort((a, b) => a.vence - b.vence);
  }, [citasHoy, hoy, ahora, pospuestas]);

  const alarma = alarmas[0];

  // Sonido + notificación la primera vez que aparece cada alarma
  useEffect(() => {
    alarmas.forEach(({ cita, tipo }) => {
      const id = `${cita.id}-${tipo}-${pospuestas[cita.id] || ''}`;
      if (avisadas.current.has(id)) return;
      avisadas.current.add(id);
      reproducirTono();
      notificarEscritorio(
        tipo !== 'fin'
          ? tipo === 'llegada' ? '¿Ha llegado el cliente?' : 'El cliente aún no ha llegado (15 min)'
          : esTapiceria(cita.tipoLavado) ? '¿Ha terminado la tapicería?' : '¿Ha terminado el lavado?',
        `Reserva ${cita.id} · ${cita.nombre} · ${String(cita.hora).slice(0, 5)}`
      );
    });
  }, [alarmas, pospuestas]);

  // Repetir el tono mientras haya un aviso sin contestar (si está activado):
  // cada 30 s los tonos cortos; la canción, 15 s después de terminar
  const hayAviso = alarmas.length > 0;
  useEffect(() => {
    if (!hayAviso) {
      detenerTono(); // por si suena una canción
      return undefined;
    }
    const intervalo = setInterval(() => {
      if (leerAjustesAviso().repetir) reproducirTono();
    }, segundosRepeticion() * 1000);
    return () => clearInterval(intervalo);
  }, [hayAviso]);

  // Aviso en la pestaña del navegador mientras haya alarmas
  useEffect(() => {
    const tituloBase = document.title.replace(/^\(\d+\) 🔔 /, '');
    document.title = alarmas.length ? `(${alarmas.length}) 🔔 ${tituloBase}` : tituloBase;
  }, [alarmas.length]);

  const cambiarEstado = async (cita, estado) => {
    detenerTono();
    // Pestaña para el WhatsApp abierta ya, dentro del clic (si no, el navegador la bloquea)
    const ventanaWhatsapp = estado === 'COMPLETADA' ? abrirVentanaWhatsapp() : null;
    setGuardando(true);
    setError(null);
    try {
      await citaService.cambiarEstado(cita.id, estado);
      if (estado === 'COMPLETADA') {
        const enviado = await enviarWhatsappCompletada(cita, ventanaWhatsapp);
        if (!enviado) setError(`Cita completada, pero el teléfono "${cita.telefono}" no es válido para WhatsApp`);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['citas-hoy-alarmas'] }),
        queryClient.invalidateQueries({ queryKey: ['citas-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['citas-web-pagos'] }),
      ]);
      // Para que Citas y Calendario, si están abiertas, se recarguen
      window.dispatchEvent(new CustomEvent('citas-actualizadas'));
    } catch (err) {
      cerrarVentanaWhatsapp(ventanaWhatsapp);
      setError(err.response?.data?.mensaje || err.message || 'No se ha podido cambiar el estado');
    } finally {
      setGuardando(false);
    }
  };

  const guardarRespuesta = (clave, valor) => {
    detenerTono();
    const nuevas = { ...pospuestas, [clave]: valor };
    setPospuestas(nuevas);
    guardarPospuestas(hoy, nuevas);
  };

  const posponerFin = (cita) => guardarRespuesta(cita.id, Date.now() + MINUTOS_POSPONER_FIN * 60 * 1000);
  const posponerLlegada = (cita) => guardarRespuesta(`llegada-${cita.id}`, true);

  if (!alarma) return null;

  const { cita, tipo } = alarma;
  const esLlegada = tipo === 'llegada' || tipo === 'llegada-final';
  const esUltimoAvisoLlegada = tipo === 'llegada-final';
  const hora = String(cita.hora).slice(0, 5);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden">
        <div className={`flex items-center gap-3 px-6 py-4 text-white ${esUltimoAvisoLlegada ? 'bg-orange-600' : esLlegada ? 'bg-amber-500' : 'bg-blue-600'}`}>
          <BellRing className="animate-bounce" size={28} />
          <div>
            <p className="text-lg font-bold">
              {esLlegada
                ? '¿Ha llegado el cliente?'
                : esTapiceria(cita.tipoLavado) ? '¿Ha terminado la tapicería?' : '¿Ha terminado el lavado?'}
            </p>
            <p className="text-sm opacity-90">
              {esLlegada
                ? esUltimoAvisoLlegada
                  ? `Han pasado ${MINUTOS_LLEGADA} minutos: si no ha llegado, la cita queda anulada`
                  : 'Es la hora de la cita'
                : `Lleva ${textoDuracion(minutosHastaFin(cita))} o más en proceso${cita.horaInicio ? ` (desde las ${cita.horaInicio})` : ''}`}
            </p>
          </div>
        </div>

        <div className="px-6 py-5 space-y-2">
          <p className="text-sm text-gray-500">Reserva <span className="font-mono font-bold text-gray-700">#{cita.id}</span></p>
          <p className="text-xl font-semibold text-gray-900">{cita.nombre}</p>
          <p className="text-gray-700">
            <Clock size={14} className="inline mr-1 -mt-0.5" />
            {hora} · {nombreServicio(cita.tipoLavado)} · {cita.modeloVehiculo}
          </p>
          {cita.telefono && (
            <a href={`tel:${cita.telefono}`} className="inline-flex items-center gap-1 text-blue-600 hover:underline">
              <Phone size={14} /> {cita.telefono}
            </a>
          )}
          {error && <p className="text-sm text-red-600">❌ {error}</p>}
          {alarmas.length > 1 && (
            <p className="text-xs text-gray-400">Quedan {alarmas.length - 1} aviso(s) más después de este</p>
          )}
        </div>

        <div className="px-6 pb-6 flex flex-col gap-2">
          {esLlegada ? (
            <>
              <button
                type="button"
                disabled={guardando}
                onClick={() => cambiarEstado(cita, 'EN_PROCESO')}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 font-semibold text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-60"
              >
                {guardando ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}
                Sí, ha llegado → EN PROCESO
              </button>
              {esUltimoAvisoLlegada ? (
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => cambiarEstado(cita, 'NO_PRESENTADO')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60"
                >
                  <UserX size={18} /> No se ha presentado → NO PRESENTADO
                </button>
              ) : (
                <button
                  type="button"
                  disabled={guardando}
                  onClick={() => posponerLlegada(cita)}
                  className="px-4 py-3 font-medium text-gray-700 border rounded-lg hover:bg-gray-50 disabled:opacity-60"
                >
                  Todavía no (volver a avisar a los {MINUTOS_LLEGADA} minutos)
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={guardando}
                onClick={() => cambiarEstado(cita, 'COMPLETADA')}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 font-semibold text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-60"
              >
                {guardando ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle size={18} />}
                Sí, terminado → COMPLETADA
              </button>
              <button
                type="button"
                disabled={guardando}
                onClick={() => posponerFin(cita)}
                className="px-4 py-3 font-medium text-gray-700 border rounded-lg hover:bg-gray-50 disabled:opacity-60"
              >
                Todavía no (volver a preguntar en {MINUTOS_POSPONER_FIN} minutos)
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AlarmasCitas;
