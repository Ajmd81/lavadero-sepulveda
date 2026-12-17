import { useState } from 'react';
import { Volume2, VolumeX, Play, Repeat } from 'lucide-react';
import {
  TONOS,
  SEGUNDOS_REPETICION,
  leerAjustesAviso,
  guardarAjustesAviso,
  reproducirTono,
} from '../utils/tonosAviso';

/**
 * Ajustes del sonido de los avisos de citas (llegada y fin del servicio).
 * Se guardan en este navegador: cada ordenador o móvil puede tener los suyos.
 */
const AjustesAvisos = () => {
  const [ajustes, setAjustes] = useState(() => leerAjustesAviso());

  const actualizar = (cambios) => {
    const nuevos = { ...ajustes, ...cambios };
    setAjustes(nuevos);
    guardarAjustesAviso(nuevos);
  };

  const elegirTono = (tono) => {
    actualizar({ tono });
    reproducirTono(tono, ajustes.volumen);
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
      </div>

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
            Vuelve a sonar cada {SEGUNDOS_REPETICION} segundos mientras el aviso siga en pantalla.
          </span>
        </span>
      </label>

      <button
        type="button"
        onClick={() => reproducirTono()}
        disabled={ajustes.tono === 'ninguno'}
        className="inline-flex items-center gap-2 px-5 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
      >
        <Play size={18} /> Probar sonido
      </button>

      <p className="text-xs text-gray-500">
        El navegador solo deja sonar avisos después de haber hecho algún clic en el panel.
        Si el ordenador está silenciado o con el volumen bajo, tampoco se oirá.
      </p>
    </div>
  );
};

export default AjustesAvisos;
