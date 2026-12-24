import { useState, useEffect } from 'react';
import citaService from '../../services/citaService';
import api from '../../services/api';
import { abrirVentanaWhatsapp, cerrarVentanaWhatsapp, enviarWhatsappCompletada } from '../../utils/whatsappCompletada';

// Todos los estados del enum EstadoCita del backend, en el orden natural del flujo
const ESTADOS_CITA = [
  { valor: 'PENDIENTE', etiqueta: 'PENDIENTE' },
  { valor: 'CONFIRMADA', etiqueta: 'CONFIRMADA' },
  { valor: 'EN_PROCESO', etiqueta: 'EN PROCESO' },
  { valor: 'COMPLETADA', etiqueta: 'COMPLETADA' },
  { valor: 'NO_PRESENTADO', etiqueta: 'NO PRESENTADO' },
  { valor: 'CANCELADA', etiqueta: 'CANCELADA' },
];

const Citas = () => {
  const [citas, setCitas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingCita, setEditingCita] = useState(null);
  const [tiposLavado, setTiposLavado] = useState([]);

  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const [horariosDisponibles, setHorariosDisponibles] = useState([]);
  const [horariosPortDia, setHorariosPortDia] = useState({});
  const [loadingHorarios, setLoadingHorarios] = useState(false);
  const [validandoDisponibilidad, setValidandoDisponibilidad] = useState(false);

  // ─── Vehículo: marca → modelo → tipos de lavado según su categoría ───────
  const [marcasModelos, setMarcasModelos] = useState({});        // { Marca: [{id, name}] }
  const [marca, setMarca] = useState('');
  const [modeloId, setModeloId] = useState('');
  const [categoriaVehiculo, setCategoriaVehiculo] = useState(''); // descripción legible
  const [serviciosDisponibles, setServiciosDisponibles] = useState(null); // null = todos
  const [clasificando, setClasificando] = useState(false);
  const [errorClasificacion, setErrorClasificacion] = useState('');

  const [formData, setFormData] = useState({
    nombre: '',
    telefono: '',
    email: '',
    fecha: '',
    hora: '',
    tipoLavado: '',
    modeloVehiculo: '',
    observaciones: '',
  });

  useEffect(() => {
    cargarCitas();
    cargarTiposLavado();
    cargarHorariosConfiguracion();
  }, [currentPage, pageSize]);

  // Recargar cuando una alarma de llegada cambia el estado de una cita
  useEffect(() => {
    const recargar = () => cargarCitas();
    window.addEventListener('citas-actualizadas', recargar);
    return () => window.removeEventListener('citas-actualizadas', recargar);
  }, [currentPage, pageSize]);

  // Catálogo de marcas y modelos (solo una vez)
  useEffect(() => {
    api.get('/vehicle/brands-models')
      .then(res => setMarcasModelos(res.data || {}))
      .catch(err => console.error('Error cargando marcas y modelos:', err));
  }, []);

  // Cuando cambia la fecha, recalcular horarios disponibles
  useEffect(() => {
    if (formData.fecha) {
      cargarHorariosDisponibles(formData.fecha);
    } else {
      setHorariosDisponibles([]);
    }
  }, [formData.fecha, horariosPortDia]);

  /**
   * Carga la configuración de horarios de la BD (todos los días)
   */
  const cargarHorariosConfiguracion = async () => {
    try {
      const response = await citaService.getHorariosDiaSemana();
      if (response?.data && Array.isArray(response.data)) {
        // Convertir lista de HorarioDiaSemana a un mapa por día
        const mapa = {};
        response.data.forEach(horario => {
          mapa[horario.diaSemana] = horario;
        });
        setHorariosPortDia(mapa);
      }
    } catch (err) {
      console.error('Error cargando horarios por día:', err);
      setHorariosPortDia({});
    }
  };

  const cargarCitas = async () => {
    setLoading(true);
    try {
      const response = await citaService.getAllPaginado(currentPage, pageSize, 'fecha', 'desc');
      const data = response.data;
      if (data.content) {
        const citasOrdenadas = data.content.sort((a, b) => {
          const fechaA = new Date(a.fecha);
          const fechaB = new Date(b.fecha);
          if (fechaA.getTime() !== fechaB.getTime()) return fechaB.getTime() - fechaA.getTime();
          const horaA = a.hora ? a.hora.split(':') : ['00', '00'];
          const horaB = b.hora ? b.hora.split(':') : ['00', '00'];
          return (parseInt(horaA[0]) * 60 + parseInt(horaA[1])) - (parseInt(horaB[0]) * 60 + parseInt(horaB[1]));
        });
        setCitas(citasOrdenadas);
        setTotalPages(data.totalPages);
        setTotalElements(data.totalElements);
      } else {
        setCitas(data || []);
      }
      setError(null);
    } catch (err) {
      setError('Error al cargar las citas: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const cargarTiposLavado = async () => {
    try {
      const response = await citaService.getTiposLavado();
      if (response?.data && Array.isArray(response.data)) setTiposLavado(response.data);
    } catch (err) {
      console.error('Error cargando tipos de lavado:', err);
    }
  };

  /**
   * Calcula los horarios disponibles para una fecha específica.
   * Usa los horarios de HorarioDiaSemana de la BD.
   */
  const cargarHorariosDisponibles = async (fecha) => {
    if (!fecha) {
      setHorariosDisponibles([]);
      return;
    }

    setLoadingHorarios(true);
    try {
      // Convertir fecha de YYYY-MM-DD a DD/MM/YYYY
      const [year, month, day] = fecha.split('-');
      const fechaFormato = `${day}/${month}/${year}`;

      console.log("📋 Pidiendo horarios para:", fechaFormato);

      // Llamar directamente al backend
      const response = await citaService.getHorariosDisponibles(fechaFormato);

      console.log("📋 Response del backend:", response);

      // Axios devuelve directamente el array o en response.data
      let horariosFinales = Array.isArray(response) ? response : (response?.data || []);

      console.log("✅ Horarios finales:", horariosFinales);

      // Asegurar formato correcto (HH:mm) con cero inicial
      if (Array.isArray(horariosFinales)) {
        horariosFinales = horariosFinales.map(h => {
          const str = String(h).substring(0, 5);
          if (str.length === 4 && str[0] !== '0') {
            return '0' + str;
          }
          return str;
        });
      }

      // Si estamos editando, agregar la hora actual aunque no esté disponible
      if (editingCita?.hora) {
        const horaActual = editingCita.hora.substring(0, 5);
        if (!horariosFinales.includes(horaActual)) {
          horariosFinales.push(horaActual);
          horariosFinales.sort();
        }
      }

      setHorariosDisponibles(horariosFinales);
    } catch (err) {
      console.error('❌ Error cargando horarios disponibles:', err);
      setHorariosDisponibles([]);
    } finally {
      setLoadingHorarios(false);
    }
  };

  const validarDisponibilidad = async (fecha, hora) => {
    setValidandoDisponibilidad(true);
    try {
      const response = await citaService.checkDisponibilidad(fecha, hora);
      return !response?.data;  // ← Cambio aquí
    } catch (err) {
      console.error('Error validando disponibilidad:', err);
      return false;
    } finally {
      setValidandoDisponibilidad(false);
    }
  };

  // ─── Vehículo ─────────────────────────────────────────────────────────────

  const capitalizar = (txt) => (txt ? txt.charAt(0).toUpperCase() + txt.slice(1) : '');

  const resetVehiculo = () => {
    setMarca('');
    setModeloId('');
    setCategoriaVehiculo('');
    setServiciosDisponibles(null);
    setErrorClasificacion('');
  };

  /**
   * Pide al backend la categoría del modelo y deja solo los lavados válidos.
   * Si el tipo actual sigue siendo válido se mantiene; si no, se preselecciona
   * el Lavado Completo de su categoría.
   */
  const clasificarVehiculo = async (id, tipoActual = '') => {
    setClasificando(true);
    setErrorClasificacion('');
    try {
      // El id va en la URL (no en "params") para que funcione con cualquier cliente HTTP
      const res = await api.get(`/vehicle/classify-by-id?id=${encodeURIComponent(id)}`);
      const data = res?.data ?? res; // axios devuelve {data}; otros wrappers, el cuerpo directo

      // Los servicios pueden llegar como "LAVADO_X" o como objeto {name: "LAVADO_X", ...}
      const disponibles = (data?.availableServices || [])
        .map(s => (typeof s === 'string' ? s : (s?.name || s?.nombre)))
        .filter(Boolean);

      if (disponibles.length === 0) {
        throw new Error('El backend no devolvió servicios para este modelo');
      }

      // Turismo y ranchera comparten carrocería: se ofrecen las dos variantes
      const esTurismo = data.category === 'turismo' || data.category === 'ranchera';
      const servicios = esTurismo
        ? [...new Set([
            ...disponibles,
            ...tiposLavado.map(t => t.nombre).filter(n => n.endsWith('_TURISMO') || n.endsWith('_RANCHERA')),
          ])]
        : disponibles;

      setServiciosDisponibles(servicios);
      setCategoriaVehiculo(data.categoryDescription || data.category || '');

      const porDefecto = disponibles.find(n => n.startsWith('LAVADO_COMPLETO_')) || servicios[0] || '';
      setFormData(prev => ({
        ...prev,
        tipoLavado: servicios.includes(tipoActual) ? tipoActual : porDefecto,
      }));
    } catch (err) {
      console.error('Error clasificando vehículo:', err);
      setServiciosDisponibles(null); // si falla, se muestran todos
      setCategoriaVehiculo('');
      const status = err?.response?.status;
      setErrorClasificacion(
        `No se pudo detectar la categoría del modelo${status ? ` (error ${status})` : ''}. ` +
        'Se muestran todos los lavados: elige el adecuado manualmente.'
      );
    } finally {
      setClasificando(false);
    }
  };

  const handleMarcaChange = (e) => {
    setMarca(e.target.value);
    setModeloId('');
    setErrorClasificacion('');
    setCategoriaVehiculo('');
    setServiciosDisponibles(null);
    setFormData(prev => ({ ...prev, modeloVehiculo: '', tipoLavado: '' }));
  };

  const handleModeloChange = (e) => {
    const id = e.target.value;
    setModeloId(id);
    if (!id) {
      setErrorClasificacion('');
      setCategoriaVehiculo('');
      setServiciosDisponibles(null);
      setFormData(prev => ({ ...prev, modeloVehiculo: '', tipoLavado: '' }));
      return;
    }
    const modelo = (marcasModelos[marca] || []).find(m => String(m.id) === String(id));
    setFormData(prev => ({ ...prev, modeloVehiculo: modelo ? modelo.name : '', tipoLavado: '' }));
    clasificarVehiculo(id);
  };

  /** Al editar: localiza marca y modelo por el nombre guardado en la cita */
  const preseleccionarVehiculo = (cita) => {
    const nombre = (cita.modeloVehiculo || '').trim().toLowerCase();
    if (!nombre) { resetVehiculo(); return; }
    for (const [brand, modelos] of Object.entries(marcasModelos)) {
      const encontrado = modelos.find(m => m.name.toLowerCase() === nombre);
      if (encontrado) {
        setMarca(brand);
        setModeloId(String(encontrado.id));
        clasificarVehiculo(encontrado.id, cita.tipoLavado);
        return;
      }
    }
    resetVehiculo(); // no está en el catálogo: se conserva el texto guardado
  };

  const tiposFiltrados = serviciosDisponibles
    ? tiposLavado.filter(t => serviciosDisponibles.includes(t.nombre))
    : tiposLavado;

  // Cita antigua cuyo modelo no está en el catálogo: no obligar a elegir uno nuevo
  const modeloFueraDeCatalogo = !!editingCita && !modeloId && !!formData.modeloVehiculo;

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const guardarCita = async (e) => {
    e.preventDefault();
    const disponible = await validarDisponibilidad(formData.fecha, formData.hora);
    if (!disponible) {
      setError('El horario no está disponible. Por favor, selecciona otro.');
      return;
    }

    try {
      if (editingCita) {
        await citaService.update(editingCita.id, formData);
      } else {
        await citaService.create(formData);
      }
      cargarCitas();
      cerrarModal();
      setFormData({ nombre: '', telefono: '', email: '', fecha: '', hora: '', tipoLavado: '', modeloVehiculo: '', observaciones: '' });
    } catch (err) {
      setError('Error al guardar la cita: ' + err.message);
    }
  };

  const abrirModalEditar = (cita) => {
    setEditingCita(cita);
    setFormData(cita);
    preseleccionarVehiculo(cita);
    setShowModal(true);
  };

  const abrirModalNueva = () => {
    setEditingCita(null);
    resetVehiculo();
    setShowModal(true);
  };

  const cerrarModal = () => {
    setShowModal(false);
    setEditingCita(null);
    resetVehiculo();
    setFormData({ nombre: '', telefono: '', email: '', fecha: '', hora: '', tipoLavado: '', modeloVehiculo: '', observaciones: '' });
  };

  const eliminarCita = async (id) => {
    if (!window.confirm('¿Estás seguro de que deseas eliminar esta cita?')) return;
    try {
      await citaService.delete(id);
      // Si era la única cita de la página (y no es la primera), volver a la anterior.
      // Cambiar currentPage ya dispara la recarga a través del useEffect.
      if (citas.length === 1 && currentPage > 0) {
        setCurrentPage(currentPage - 1);
      } else {
        cargarCitas();
      }
    } catch (err) {
      setError('Error al eliminar la cita: ' + err.message);
    }
  };

  const cambiarEstado = async (cita, nuevoEstado) => {
    // Pestaña para el WhatsApp abierta ya, dentro del clic (si no, el navegador la bloquea)
    const ventanaWhatsapp =
      nuevoEstado === 'COMPLETADA' && cita.estado !== 'COMPLETADA' ? abrirVentanaWhatsapp() : null;
    try {
      await citaService.cambiarEstado(cita.id, nuevoEstado);
      if (ventanaWhatsapp) {
        const enviado = await enviarWhatsappCompletada(cita, ventanaWhatsapp);
        if (!enviado) setError(`Cita completada, pero el teléfono "${cita.telefono}" no es válido para WhatsApp`);
      }
      cargarCitas();
    } catch (err) {
      cerrarVentanaWhatsapp(ventanaWhatsapp);
      setError('Error al cambiar el estado: ' + err.message);
    }
  };

  const getPaginaInicio = () => (totalElements === 0 ? 0 : currentPage * pageSize + 1);
  const esUltimaPagina = currentPage >= totalPages - 1;
  const getPaginaFin = () => Math.min((currentPage + 1) * pageSize, totalElements);
  const irAPagina = (pagina) => setCurrentPage(pagina);
  const cambiarTamanoPagina = (size) => {
    setPageSize(size);
    setCurrentPage(0);
  };

  return (
    <div className="p-6 bg-white rounded-lg shadow-lg">
      <div className="flex items-center justify-between flex-wrap gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div style={{ width: 48, height: 48, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img src="/assets/icons/citas.png" alt="Citas" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Gestión de Citas</h1>
            <p className="text-base text-gray-600">Total: <span className="font-semibold text-blue-600">{totalElements}</span> citas</p>
          </div>
        </div>
        <button onClick={abrirModalNueva} className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium">
          + Nueva Cita
        </button>
      </div>

      {/* Error flotante: no empuja la tabla hacia abajo (evita saltos de diseño) */}
      {error && (
        <div role="alert" className="fixed top-4 right-4 z-40 max-w-md flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg p-4 text-red-800 shadow-lg">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} aria-label="Cerrar" className="text-red-600 hover:text-red-900">✕</button>
        </div>
      )}

      {/* Spinner solo en la primera carga; en las recargas la tabla se queda en su sitio */}
      {loading && citas.length === 0 ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
        </div>
      ) : (
        <>
          <div
            className={`overflow-x-auto transition-opacity ${loading ? 'opacity-50 pointer-events-none' : ''}`}
            aria-busy={loading}
          >
            <table className="w-full border-collapse border border-gray-300">
              <thead className="bg-gray-100">
                <tr>
                  <th className="border border-gray-300 px-4 py-2 text-left">Fecha</th>
                  <th className="border border-gray-300 px-4 py-2 text-left">Hora</th>
                  <th className="border border-gray-300 px-4 py-2 text-left">Cliente</th>
                  <th className="border border-gray-300 px-4 py-2 text-left">Teléfono</th>
                  <th className="border border-gray-300 px-4 py-2 text-left">Vehículo</th>
                  <th className="border border-gray-300 px-4 py-2 text-left">Estado</th>
                  <th className="border border-gray-300 px-4 py-2 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {citas.map((cita, idx) => (
                  <tr key={cita.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="border border-gray-300 px-4 py-2">{cita.fecha}</td>
                    <td className="border border-gray-300 px-4 py-2">{cita.hora}</td>
                    <td className="border border-gray-300 px-4 py-2">{cita.nombre}</td>
                    <td className="border border-gray-300 px-4 py-2">{cita.telefono}</td>
                    <td className="border border-gray-300 px-4 py-2">{cita.modeloVehiculo}</td>
                    <td className="border border-gray-300 px-4 py-2">
                      <select
                        value={cita.estado}
                        onChange={(e) => cambiarEstado(cita, e.target.value)}
                        className="border border-gray-300 rounded px-2 py-1"
                      >
                        {ESTADOS_CITA.map(({ valor, etiqueta }) => (
                          <option key={valor} value={valor}>{etiqueta}</option>
                        ))}
                      </select>
                      {cita.estado === 'CANCELADA' && cita.canceladaPorCliente && (
                        <p className="text-xs text-red-800 mt-1 max-w-xs break-words">
                          Cancelada por el cliente: {cita.motivoCancelacion}
                          {cita.comentarioCancelacion && <> · «{cita.comentarioCancelacion}»</>}
                        </p>
                      )}
                    </td>
                    <td className="border border-gray-300 px-4 py-2 text-center">
                      <button onClick={() => abrirModalEditar(cita)} className="bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded text-sm mr-2">Editar</button>
                      <button onClick={() => eliminarCita(cita.id)} className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded text-sm">Eliminar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex justify-between items-center">
            <div className="flex items-center gap-4">
              <p className="text-gray-700">Mostrando {getPaginaInicio()} a {getPaginaFin()} de {totalElements}</p>
              <label className="flex items-center gap-2 text-gray-700">
                Mostrar
                <select
                  value={pageSize}
                  onChange={(e) => cambiarTamanoPagina(Number(e.target.value))}
                  className="border border-gray-300 rounded px-2 py-1"
                >
                  {[10, 20, 50].map(size => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex gap-2">
              <button onClick={() => irAPagina(0)} disabled={currentPage === 0} className="px-4 py-2 border rounded disabled:opacity-50">Primera</button>
              <button onClick={() => irAPagina(currentPage - 1)} disabled={currentPage === 0} className="px-4 py-2 border rounded disabled:opacity-50">Anterior</button>
              <button onClick={() => irAPagina(currentPage + 1)} disabled={esUltimaPagina} className="px-4 py-2 border rounded disabled:opacity-50">Siguiente</button>
              <button onClick={() => irAPagina(totalPages - 1)} disabled={esUltimaPagina} className="px-4 py-2 border rounded disabled:opacity-50">Última</button>
            </div>
          </div>
        </>
      )}

      {showModal && (
        /* Formulario a pantalla completa: cabecera, campos con scroll y botones fijos abajo */
        <div className="fixed inset-0 z-50 bg-white flex flex-col" role="dialog" aria-modal="true">
          <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-gray-200">
            <h2 className="text-2xl font-bold text-gray-900">{editingCita ? 'Editar Cita' : 'Nueva Cita'}</h2>
            <button
              type="button"
              onClick={cerrarModal}
              aria-label="Cerrar"
              className="text-gray-500 hover:text-gray-900 text-2xl leading-none px-2"
            >
              ✕
            </button>
          </div>

          <form onSubmit={guardarCita} className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-6 flex flex-col gap-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Nombre *</label>
                  <input type="text" name="nombre" value={formData.nombre} onChange={handleInputChange} className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500" required />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Teléfono *</label>
                  <input type="tel" name="telefono" value={formData.telefono} onChange={handleInputChange} className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500" required />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Marca Vehículo *</label>
                  <select value={marca} onChange={handleMarcaChange} className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500" required={!modeloFueraDeCatalogo}>
                    <option value="">Seleccionar marca</option>
                    {Object.keys(marcasModelos).sort().map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Modelo Vehículo *</label>
                  <select value={modeloId} onChange={handleModeloChange} className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100" required={!modeloFueraDeCatalogo} disabled={!marca}>
                    <option value="">{marca ? 'Seleccionar modelo' : 'Primero elige la marca'}</option>
                    {(marcasModelos[marca] || []).map(m => (
                      <option key={m.id} value={m.id}>{capitalizar(m.name)}</option>
                    ))}
                  </select>
                  {modeloFueraDeCatalogo && (
                    <p className="text-sm text-amber-700 mt-2">
                      Modelo guardado: <strong>{formData.modeloVehiculo}</strong> (no está en el catálogo).
                      Elige marca y modelo solo si quieres cambiarlo.
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Fecha *</label>
                  <input type="date" name="fecha" value={formData.fecha} onChange={handleInputChange} className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500" required />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Hora *</label>
                  <select name="hora" value={formData.hora} onChange={handleInputChange} className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100" required disabled={!formData.fecha || loadingHorarios}>
                    <option value="">{loadingHorarios ? 'Cargando...' : 'Seleccionar hora'}</option>
                    {horariosDisponibles.map(hora => <option key={hora} value={hora}>{hora}</option>)}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Tipo Lavado *
                    {categoriaVehiculo && (
                      <span className="ml-2 font-normal text-blue-700">Categoría detectada: {categoriaVehiculo}</span>
                    )}
                  </label>
                  <select name="tipoLavado" value={formData.tipoLavado} onChange={handleInputChange} className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100" required disabled={clasificando}>
                    <option value="">{clasificando ? 'Calculando lavados para este modelo...' : 'Seleccionar tipo'}</option>
                    {tiposFiltrados.map(tipo => (
                      <option key={tipo.nombre} value={tipo.nombre}>{tipo.descripcion} — {Number(tipo.precio).toFixed(2)} €</option>
                    ))}
                  </select>
                  {errorClasificacion && (
                    <p className="text-sm text-red-700 mt-2">{errorClasificacion}</p>
                  )}
                </div>
              </div>

              {/* Observaciones rellena el alto que sobra */}
              <div className="flex-1 flex flex-col min-h-[8rem]">
                <label className="block text-sm font-semibold text-gray-700 mb-2">Observaciones</label>
                <textarea name="observaciones" value={formData.observaciones || ''} onChange={handleInputChange} className="w-full bg-white border border-gray-300 rounded-lg px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 flex-1 resize-none" />
              </div>
            </div>

            <div className="shrink-0 flex justify-end gap-3 px-6 py-4 border-t border-gray-200 bg-gray-50">
              <button type="button" onClick={cerrarModal} className="px-6 py-3 border border-gray-300 rounded-lg bg-white hover:bg-gray-100 font-medium">Cancelar</button>
              <button type="submit" disabled={validandoDisponibilidad} className="px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium">
                {validandoDisponibilidad ? 'Validando...' : editingCita ? 'Actualizar' : 'Crear'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Citas;