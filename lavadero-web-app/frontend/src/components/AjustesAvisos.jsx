import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, Repeat, Square, Music, Upload, Trash2, Loader2 } from 'lucide-react';
import {
  TONOS,
  SEGUNDOS_REPETICION,
  SEGUNDOS_CANCION,
  SEGUNDOS_REPETICION_CANCION,
  MAX_MB_CANCION,
  leerAjustesAviso,
  guardarAjustesAviso,
  reproducirTono,
  detenerTono,
  guardarCancion,
  borrarCancion,
} from '../utils/tonosAviso';

/**
 * Ajustes del sonido de los avisos de citas (llegada y fin del servicio).
 * Se guardan en este navegador: cada ordenador o móvil puede tener los suyos.
 */
const AjustesAvisos = () => {
  const [ajustes, setAjustes] = useState(() => leerAjustesAviso());
  const [subiendo, setSubiendo] = useState(false);
  const [errorCancion, setErrorCancion] = useState(null);
  const inputArchivo = useRef(null);

  // Al salir de la pantalla, que no se quede sonando la canción de prueba
  useEffect(() => () => detenerTono(), []);

  const actualizar = (cambios) => {
    const nuevos = { ...ajustes, ...cambios };
    setAjustes(nuevos);
    guardarAjustesAviso(nuevos);
    return nuevos;
  };

  const elegirTono = (tono) => {
    detenerTono();
    if (tono === 'cancion' && !ajustes.cancionNombre) {
      // Sin canción todavía: primero hay que elegir el archivo
      inputArchivo.current?.click();
      return;
    }
    actualizar({ tono });
    reproducirTono(tono, ajustes.volumen);
  };

  const subirCancion = async (e) => {
    const archivo = e.target.files?.[0];
    e.target.value = ''; // permitir elegir el mismo archivo otra vez
    if (!archivo) return;
    setErrorCancion(null);
    setSubiendo(true);
    detenerTono();
    try {
      await guardarCancion(archivo);
      actualizar({ tono: 'cancion', cancionNombre: archivo.name, cancionInicio: 0 });
      reproducirTono('cancion', ajustes.volumen);
    } catch (err) {
      setErrorCancion(err.message || 'No se ha podido guardar la canción');
    } finally {
      setSubiendo(false);
    }
  };

  const quitarCancion = async () => {
    detenerTono();
    await borrarCancion().catch(() => {});
    actualizar({
      tono: ajustes.tono === 'cancion' ? 'campana' : ajustes.tono,
      cancionNombre: null,
      cancionInicio: 0,
    });
  };

  const porcentaje = Math.round(ajustes.volumen * 100);

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h3 className="text-lg font-bold text-gray-900">Sonido de los avisos</h3>
        <p className="text-sm text-gray-600 mt-1">
          Suena cuando llega la hora de una cita y cuando toca comprobar si un servicio ha terminado.
          Se guarda en este navegador.
        </p>
      </div>

      {/* Tono */}
      <div>
        <p className="block text-sm font-medium text-gray-700 mb-2">Tono</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {TONOS.map((tono) => (
            <label
              key={tono.id}
              className={`flex items-center gap-3 px-4 py-3 border rounded-lg cursor-pointer transition-colors ${
                ajustes.tono === tono.id ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:bg-gray-50'
              }`}
            >
              <input
                type="radio"
                name="tono-aviso"
                value={tono.id}
                checked={ajustes.tono === tono.id}
                onChange={() => elegirTono(tono.id)}
                className="text-blue-600"
              />
              <span className="text-gray-800">{tono.nombre}</span>
            </label>
          ))}
        </div>
        <p className="text-xs text-gray-500 mt-2">Al elegir un tono suena una vez para que lo escuches.</p>

        <input
          ref={inputArchivo}
          type="file"
          accept="audio/*"
          onChange={subirCancion}
          className="hidden"
        />
        {errorCancion && <p className="text-sm text-red-600 mt-2">❌ {errorCancion}</p>}
      </div>

      {/* Canción propia */}
      {(ajustes.tono === 'cancion' || ajustes.cancionNombre) && (
        <div className="p-4 border rounded-lg bg-gray-50 space-y-3">
          <p className="flex items-center gap-2 font-medium text-gray-800">
            <Music size={18} className="text-blue-600" /> Canción propia
          </p>

          {ajustes.cancionNombre ? (
            <p className="text-sm text-gray-700 break-all">🎵 {ajustes.cancionNombre}</p>
          ) : (
            <p className="text-sm text-gray-500">Todavía no has elegido ninguna canción.</p>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => inputArchivo.current?.click()}
              disabled={subiendo}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm text-blue-700 bg-white border border-blue-300 rounded-lg hover:bg-blue-50 disabled:opacity-50"
            >
              {subiendo ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
              {ajustes.cancionNombre ? 'Cambiar canción' : 'Elegir canción'}
            </button>
            {ajustes.cancionNombre && (
              <button
                type="button"
                onClick={quitarCancion}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50"
              >
                <Trash2 size={16} /> Quitar
              </button>
            )}
          </div>

          {ajustes.cancionNombre && (
            <label className="flex items-center gap-2 text-sm text-gray-700">
              Empezar en el segundo
              <input
                type="number"
                min="0"
                step="1"
                value={ajustes.cancionInicio}
                onChange={(e) => actualizar({ cancionInicio: Math.max(0, Number(e.target.value) || 0) })}
                className="w-20 px-2 py-1 border rounded"
              />
              <span className="text-gray-500">(para saltarse la intro)</span>
            </label>
          )}

          <p className="text-xs text-gray-500">
            MP3, M4A, WAV u OGG de hasta {MAX_MB_CANCION} MB. Suena como máximo {SEGUNDOS_CANCION} segundos
            y se para al contestar el aviso. Se guarda solo en este navegador.
          </p>
        </div>
      )}

      {/* Volumen */}
      <div>
        <label htmlFor="volumen-aviso" className="block text-sm font-medium text-gray-700 mb-2">
          Volumen: {porcentaje}%
        </label>
        <div className="flex items-center gap-3">
          <VolumeX size={18} className="text-gray-400" />
          <input
            id="volumen-aviso"
            type="range"
            min="0"
            max="100"
            step="5"
            value={porcentaje}
            onChange={(e) => actualizar({ volumen: Number(e.target.value) / 100 })}
            disabled={ajustes.tono === 'ninguno'}
            className="flex-1 accent-blue-600"
          />
          <Volume2 size={18} className="text-gray-400" />
        </div>
      </div>

      {/* Repetir */}
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={ajustes.repetir}
          onChange={(e) => actualizar({ repetir: e.target.checked })}
          disabled={ajustes.tono === 'ninguno'}
          className="mt-1 text-blue-600 rounded"
        />
        <span>
          <span className="flex items-center gap-1 font-medium text-gray-800">
            <Repeat size={16} /> Repetir hasta que se conteste
          </span>
          <span className="block text-sm text-gray-500">
            Vuelve a sonar cada{' '}
            {ajustes.tono === 'cancion' ? SEGUNDOS_REPETICION_CANCION : SEGUNDOS_REPETICION} segundos
            mientras el aviso siga en pantalla.
          </span>
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => { detenerTono(); reproducirTono(); }}
          disabled={ajustes.tono === 'ninguno'}
          className="inline-flex items-center gap-2 px-5 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
        >
          <Play size={18} /> Probar sonido
        </button>
        {ajustes.tono === 'cancion' && (
          <button
            type="button"
            onClick={detenerTono}
            className="inline-flex items-center gap-2 px-5 py-2 text-gray-700 border rounded-lg hover:bg-gray-50"
          >
            <Square size={16} /> Parar
          </button>
        )}
      </div>

      <p className="text-xs text-gray-500">
        El navegador solo deja sonar avisos después de haber hecho algún clic en el panel.
        Si el ordenador está silenciado o con el volumen bajo, tampoco se oirá.
      </p>
    </div>
  );
};

export default AjustesAvisos;
