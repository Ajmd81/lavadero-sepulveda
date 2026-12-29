import { useEffect, useRef } from 'react';
import api from '../../services/api';

/**
 * Agencia de IA: oficina 3D con cinco equipos que preparan borradores con los datos del negocio.
 * La oficina vive en public/agencia (HTML y JS sin compilar) y se muestra en un marco del mismo dominio.
 * Le prestamos nuestro cliente `api`, que ya lleva la sesión y redirige al login si caduca.
 */
const Agencia = () => {
  const marco = useRef(null);

  useEffect(() => {
    window.agenciaApi = api;
    // Se carga aquí, y no en el JSX, para que la oficina encuentre siempre el cliente ya puesto
    marco.current.src = '/agencia/index.html';
    return () => {
      delete window.agenciaApi;
    };
  }, []);

  return (
    <div className="-mx-6 -my-6 h-screen">
      <iframe
        ref={marco}
        title="Agencia de IA"
        className="block w-full h-full border-0"
        allow="fullscreen; clipboard-write"
      />
    </div>
  );
};

export default Agencia;
