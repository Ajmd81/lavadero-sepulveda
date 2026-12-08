import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { BellRing, Phone, Play, UserX, Clock, Loader2 } from 'lucide-react';
import citaService from '../services/citaService';

/**
 * Alarma de llegada de clientes (activa en todo el panel mientras esté abierto).
 *
 * Pasados 15 minutos de la hora de la cita, la cita se anula si el cliente no ha llegado.
 * Si sigue PENDIENTE o CONFIRMADA, salta el aviso "¿Ha llegado el cliente?":
 *   · Sí, ha llegado       → EN_PROCESO
 *   · No se ha presentado  → NO_PRESENTADO
 * El aviso no se puede cerrar sin contestar.
 */

const MINUTOS_LLEGADA = 15;
const ESTADOS_EN_ESPERA = ['PENDIENTE', 'CONFIRMADA'];

// "LAVADO_COMPLETO_TURISMO" → "Lavado completo turismo"
const nombreServicio = (tipo) => {
  if (!tipo) return '';
  const texto = String(tipo).replace(/_/g, ' ').toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};

// Pitido corto con Web Audio (no necesita archivos de sonido)
const sonarAlarma = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [0, 0.35, 0.7].forEach((inicio) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + inicio);
      gain.gain.exponentialRampToValueAtTime(0.4, ctx.currentTime + inicio + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + inicio + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + inicio);
      osc.stop(ctx.currentTime + inicio + 0.3);
    });
    setTimeout(() => ctx.close(), 1500);
  } catch {
    // el navegador puede bloquear el sonido hasta que se interactúe con la página
  }
};

const notificarEscritorio = (titulo, cuerpo) => {
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(titulo, { body: cuerpo, tag: titulo, requireInteraction: true });
    }
  } catch {
    // notificaciones no disponibles
  }
};

const AlarmasCitas = () => {
  const queryClient = useQueryClient();
  const [ahora, setAhora] = useState(() => new Date());
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState(null);
  const avisadas = useRef(new Set());

  const hoy = format(ahora, 'yyyy-MM-dd');

  // Reloj: comprueba las alarmas cada 15 segundos
  useEffect(() => {
    const intervalo = setInterval(() => setAhora(new Date()), 15 * 1000);
    return () => clearInterval(intervalo);
  }, []);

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

  // Alarmas que tocan ahora, de la cita más antigua a la más reciente
  const alarmas = useMemo(() => {
    const lista = [];
    citasHoy.forEach((cita) => {
      if (cita.fecha !== hoy || !ESTADOS_EN_ESPERA.includes(cita.estado) || !cita.hora) return;

      const [h, m] = String(cita.hora).split(':').map(Number);
      const horaCita = new Date(ahora);
      horaCita.setHours(h, m, 0, 0);
      const minutosPasados = (ahora - horaCita) / 60000;

      if (minutosPasados >= MINUTOS_LLEGADA) {
        lista.push({ cita, horaCita });
      }
    });
    return lista.sort((a, b) => a.horaCita - b.horaCita);
  }, [citasHoy, hoy, ahora]);

  const alarma = alarmas[0];

  // Sonido + notificación la primera vez que aparece cada alarma
  useEffect(() => {
    alarmas.forEach(({ cita }) => {
      if (avisadas.current.has(cita.id)) return;
      avisadas.current.add(cita.id);
      sonarAlarma();
      notificarEscritorio(
        '¿Ha llegado el cliente?',
        `Reserva ${cita.id} · ${cita.nombre} · ${String(cita.hora).slice(0, 5)}`
      );
    });
  }, [alarmas]);

  // Aviso en la pestaña del navegador mientras haya alarmas
  useEffect(() => {
    const tituloBase = document.title.replace(/^\(\d+\) 🔔 /, '');
    document.title = alarmas.length ? `(${alarmas.length}) 🔔 ${tituloBase}` : tituloBase;
  }, [alarmas.length]);

  const cambiarEstado = async (cita, estado) => {
    setGuardando(true);
    setError(null);
    try {
      await citaService.cambiarEstado(cita.id, estado);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['citas-hoy-alarmas'] }),
        queryClient.invalidateQueries({ queryKey: ['citas-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['citas-web-pagos'] }),
      ]);
      // Para que la página de Citas, si está abierta, pueda recargarse
      window.dispatchEvent(new CustomEvent('citas-actualizadas'));
    } catch (err) {
      setError(err.response?.data?.mensaje || err.message || 'No se ha podido cambiar el estado');
    } finally {
      setGuardando(false);
    }
  };

  if (!alarma) return null;

  const { cita } = alarma;
  const hora = String(cita.hora).slice(0, 5);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md bg-white rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-6 py-4 text-white bg-orange-600">
          <BellRing className="animate-bounce" size={28} />
          <div>
            <p className="text-lg font-bold">¿Ha llegado el cliente?</p>
            <p className="text-sm opacity-90">
              Han pasado {MINUTOS_LLEGADA} minutos: si no ha llegado, la cita queda anulada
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
          <button
            type="button"
            disabled={guardando}
            onClick={() => cambiarEstado(cita, 'EN_PROCESO')}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 font-semibold text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-60"
          >
            {guardando ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}
            Sí, ha llegado → EN PROCESO
          </button>

          <button
            type="button"
            disabled={guardando}
            onClick={() => cambiarEstado(cita, 'NO_PRESENTADO')}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60"
          >
            <UserX size={18} /> No se ha presentado → NO PRESENTADO
          </button>
        </div>
      </div>
    </div>
  );
};

export default AlarmasCitas;
