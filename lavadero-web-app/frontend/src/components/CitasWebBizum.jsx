import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Smartphone, CheckCircle, Clock, AlertTriangle, Loader2, Undo2, Phone, Search } from 'lucide-react';
import citaService from '../services/citaService';

// "2026-12-11" → "11/12/2026" (sin pasar por Date para no desplazar el día por la zona horaria)
const formatearFecha = (iso) => {
  if (!iso) return '—';
  const [y, m, d] = String(iso).split('T')[0].split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

// "2026-12-08T17:30" → "08/12 17:30"
const formatearFechaHoraCorta = (iso) => {
  if (!iso) return '—';
  const [fecha, hora = ''] = String(iso).split('T');
  const [, m, d] = fecha.split('-');
  return `${d}/${m} ${hora.slice(0, 5)}`;
};

const formatearEuros = (valor) =>
  `${Number(valor || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const ETIQUETAS_ESTADO = {
  PENDIENTE: 'Pendiente',
  CONFIRMADA: 'Confirmada',
  EN_PROCESO: 'En proceso',
  COMPLETADA: 'Completada',
  NO_PRESENTADO: 'No presentado',
};

const CitasWebBizum = () => {
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [guardandoId, setGuardandoId] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const queryClient = useQueryClient();

  const pagosQuery = useQuery({
    queryKey: ['citas-web-pagos', soloPendientes],
    queryFn: () => citaService.getPagosWeb(soloPendientes),
    refetchInterval: 60 * 1000, // nuevas reservas y plazos vencidos se actualizan solos
  });

  const todasLasCitas = Array.isArray(pagosQuery.data?.data) ? pagosQuery.data.data : [];
  const pendientes = todasLasCitas.filter((c) => !c.pagado).length;
  const vencidas = todasLasCitas.filter((c) => c.plazoVencido).length;

  // Buscar por nº de reserva (lo que el cliente pone en el concepto del Bizum), nombre o teléfono.
  // "Reserva 123", "#123" o "123" buscan la reserva 123.
  const texto = busqueda.trim().toLowerCase();
  const esNumeroReserva = /^(reserva|#)/.test(texto);
  const numeroBuscado = texto.replace(/^(reserva|#)\s*/, '');
  const coincide = (c) => {
    if (/^\d+$/.test(numeroBuscado)) {
      if (String(c.id) === numeroBuscado) return true;
      // Teléfono solo si no se ha escrito "Reserva"/"#" y hay al menos 4 cifras
      return !esNumeroReserva && numeroBuscado.length >= 4 && (c.telefono || '').includes(numeroBuscado);
    }
    return (c.nombre || '').toLowerCase().includes(texto);
  };
  const citas = texto ? todasLasCitas.filter(coincide) : todasLasCitas;

  const guardarPago = async (cita, pagado) => {
    let referencia = null;

    if (pagado) {
      const respuesta = window.prompt(
        `Reserva ${cita.id} · ${cita.nombre} · ${formatearEuros(cita.importeAdelanto)}\n` +
        'La cita pasará a CONFIRMADA.\n' +
        'Referencia o concepto del Bizum (opcional):',
        ''
      );
      if (respuesta === null) return; // cancelado
      referencia = respuesta.trim() || null;
    } else if (!window.confirm(
      `¿Marcar como NO pagada la reserva ${cita.id} de ${cita.nombre}?` +
      (cita.estado === 'CONFIRMADA' ? '\nLa cita volverá a PENDIENTE.' : '')
    )) {
      return;
    }

    setGuardandoId(cita.id);
    try {
      await citaService.registrarPagoAdelantado(cita.id, pagado, referencia);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['citas-web-pagos'] }),
        queryClient.invalidateQueries({ queryKey: ['citas-dashboard'] }), // estado en "Próximas Citas"
      ]);
    } catch (err) {
      const mensaje = err.response?.data?.error || err.message;
      alert(`❌ No se ha podido guardar el pago: ${mensaje}`);
    } finally {
      setGuardandoId(null);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow">
      <div className="p-6 border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <Smartphone className="text-blue-600" size={24} />
          <div>
            <h2 className="text-xl font-bold text-gray-800">Citas web · Pago Bizum</h2>
            <p className="text-sm text-gray-500">Adelanto del 50% en las 24 h siguientes a la reserva</p>
          </div>
          {pendientes > 0 && (
            <span className="ml-1 px-2 py-1 text-xs font-semibold rounded-full bg-yellow-100 text-yellow-800">
              {pendientes} sin pagar
            </span>
          )}
          {vencidas > 0 && (
            <span className="px-2 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800">
              {vencidas} fuera de plazo
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Nº reserva, nombre o teléfono"
            className="pl-9 pr-3 py-2 text-sm border rounded-lg w-full sm:w-64 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="inline-flex rounded-lg border overflow-hidden text-sm">
          <button
            type="button"
            onClick={() => setSoloPendientes(true)}
            className={`px-4 py-2 ${soloPendientes ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
          >
            Sin pagar
          </button>
          <button
            type="button"
            onClick={() => setSoloPendientes(false)}
            className={`px-4 py-2 border-l ${!soloPendientes ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
          >
            Todas
          </button>
        </div>
        </div>
      </div>

      <div className="p-6">
        {pagosQuery.isPending ? (
          <p className="text-gray-500 flex items-center gap-2">
            <Loader2 size={16} className="animate-spin" /> Cargando citas web...
          </p>
        ) : pagosQuery.isError ? (
          <p className="text-red-600">No se han podido cargar las citas web.</p>
        ) : citas.length === 0 ? (
          <p className="text-gray-500">
            {texto
              ? 'Ninguna cita coincide con la búsqueda'
              : soloPendientes ? 'No hay citas web pendientes de pago 🎉' : 'No hay citas web recientes'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2 pr-4 font-medium">Reserva</th>
                  <th className="py-2 pr-4 font-medium">Cita</th>
                  <th className="py-2 pr-4 font-medium">Cliente</th>
                  <th className="py-2 pr-4 font-medium">Servicio</th>
                  <th className="py-2 pr-4 font-medium text-right">Adelanto 50%</th>
                  <th className="py-2 pr-4 font-medium">Plazo de pago</th>
                  <th className="py-2 pr-4 font-medium">Bizum</th>
                  <th className="py-2 font-medium text-right">Acción</th>
                </tr>
              </thead>
              <tbody>
                {citas.map((cita) => (
                  <tr
                    key={cita.id}
                    className={`border-b last:border-0 ${cita.plazoVencido ? 'bg-red-50' : ''}`}
                  >
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <span className="font-mono font-bold text-blue-700">#{cita.id}</span>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <p className="font-semibold text-gray-800">{formatearFecha(cita.fecha)}</p>
                      <p className="text-gray-600">
                        {cita.hora} · {ETIQUETAS_ESTADO[cita.estado] || cita.estado}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-gray-800">{cita.nombre}</p>
                      {cita.telefono && (
                        <a
                          href={`tel:${cita.telefono}`}
                          className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                        >
                          <Phone size={12} /> {cita.telefono}
                        </a>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="text-gray-800">{cita.servicio || cita.tipoLavado}</p>
                      <p className="text-gray-500">{cita.modeloVehiculo}</p>
                    </td>
                    <td className="py-3 pr-4 text-right whitespace-nowrap">
                      <p className="font-semibold text-gray-800">{formatearEuros(cita.importeAdelanto)}</p>
                      <p className="text-gray-500">de {formatearEuros(cita.precio)}</p>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <p className="text-gray-500">Reservada {formatearFechaHoraCorta(cita.reservadaEl)}</p>
                      {cita.pagado ? (
                        <p className="text-gray-400">—</p>
                      ) : cita.plazoVencido ? (
                        <p className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <AlertTriangle size={14} /> Venció {formatearFechaHoraCorta(cita.plazoPago)}
                        </p>
                      ) : (
                        <p className="inline-flex items-center gap-1 text-yellow-700">
                          <Clock size={14} /> Hasta {formatearFechaHoraCorta(cita.plazoPago)}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {cita.pagado ? (
                        <>
                          <span className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-green-100 text-green-800">
                            <CheckCircle size={12} /> Pagado
                          </span>
                          {cita.referenciaPago && (
                            <p className="text-xs text-gray-500 mt-1 max-w-[10rem] truncate" title={cita.referenciaPago}>
                              {cita.referenciaPago}
                            </p>
                          )}
                        </>
                      ) : (
                        <span className="px-2 py-1 text-xs font-semibold rounded bg-yellow-100 text-yellow-800">
                          Sin pagar
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      {cita.pagado ? (
                        <button
                          type="button"
                          onClick={() => guardarPago(cita, false)}
                          disabled={guardandoId === cita.id}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-gray-700 border rounded-lg hover:bg-gray-50 disabled:opacity-60"
                        >
                          <Undo2 size={14} /> Deshacer
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => guardarPago(cita, true)}
                          disabled={guardandoId === cita.id}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-60"
                        >
                          {guardandoId === cita.id
                            ? <Loader2 size={14} className="animate-spin" />
                            : <CheckCircle size={14} />}
                          Marcar pagado
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default CitasWebBizum;
