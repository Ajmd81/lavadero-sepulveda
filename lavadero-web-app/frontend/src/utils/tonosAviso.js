/**
 * Tonos de los avisos de citas, generados con Web Audio (sin archivos de sonido).
 *
 * Además se puede usar una canción propia (MP3, M4A…), que se guarda en este
 * navegador (IndexedDB) y suena como máximo SEGUNDOS_CANCION segundos.
 *
 * Los ajustes (tono, volumen y repetición) se guardan en el navegador, así que
 * cada ordenador o móvil puede tener los suyos.
 *
 * Nota: los navegadores no dejan sonar nada hasta que se ha hecho al menos un
 * clic en la página. Con el panel abierto y usado, sonará sin problema.
 */

const CLAVE_AJUSTES = 'avisos-citas-ajustes';

export const TONOS = [
  { id: 'campana', nombre: 'Campana' },
  { id: 'timbre', nombre: 'Timbre (ding-dong)' },
  { id: 'melodia', nombre: 'Melodía' },
  { id: 'alarma', nombre: 'Alarma insistente' },
  { id: 'pitido', nombre: 'Pitido corto' },
  { id: 'cancion', nombre: 'Canción propia' },
  { id: 'ninguno', nombre: 'Sin sonido' },
];

export const AJUSTES_POR_DEFECTO = {
  tono: 'campana',
  volumen: 0.8, // 0 a 1
  repetir: true, // repetir cada 30 s mientras el aviso siga sin contestar
  cancionNombre: null, // nombre del archivo de la canción propia
  cancionInicio: 0, // segundo de la canción en el que empieza a sonar
};

export const SEGUNDOS_REPETICION = 30;
export const SEGUNDOS_CANCION = 30;
// La canción se repite tras una pausa de 15 s (los tonos cortos, cada 30 s)
export const SEGUNDOS_REPETICION_CANCION = SEGUNDOS_CANCION + 15;

/** Cada cuántos segundos se repite el aviso con el tono elegido. */
export const segundosRepeticion = (ajustes = leerAjustesAviso()) =>
  ajustes.tono === 'cancion' ? SEGUNDOS_REPETICION_CANCION : SEGUNDOS_REPETICION;
export const MAX_MB_CANCION = 15;

export const leerAjustesAviso = () => {
  try {
    const guardados = JSON.parse(localStorage.getItem(CLAVE_AJUSTES) || '{}');
    return { ...AJUSTES_POR_DEFECTO, ...guardados };
  } catch {
    return { ...AJUSTES_POR_DEFECTO };
  }
};

export const guardarAjustesAviso = (ajustes) => {
  try {
    localStorage.setItem(CLAVE_AJUSTES, JSON.stringify(ajustes));
    // Avisar a AlarmasCitas (misma pestaña) de que han cambiado
    window.dispatchEvent(new CustomEvent('ajustes-aviso-cambiados'));
  } catch {
    // sin almacenamiento: se usan los ajustes por defecto
  }
};

// ─── Síntesis ────────────────────────────────────────────────────────────────

/** Una nota con ataque rápido y caída exponencial. */
const nota = (ctx, salida, { frecuencia, inicio, duracion, tipo = 'sine', volumen = 1 }) => {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = tipo;
  osc.frequency.value = frecuencia;
  const t0 = ctx.currentTime + inicio;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(Math.max(volumen, 0.0002), t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duracion);
  osc.connect(gain).connect(salida);
  osc.start(t0);
  osc.stop(t0 + duracion + 0.05);
};

/** Campana: fundamental + parciales inarmónicos que se apagan a distinto ritmo. */
const campanada = (ctx, salida, frecuencia, inicio) => {
  [
    [1, 1, 1.8],
    [2.0, 0.5, 1.2],
    [2.76, 0.35, 0.9],
    [5.4, 0.15, 0.5],
  ].forEach(([mult, vol, dur]) =>
    nota(ctx, salida, { frecuencia: frecuencia * mult, inicio, duracion: dur, volumen: vol })
  );
};

const PATRONES = {
  // Dos campanadas
  campana: (ctx, salida) => {
    campanada(ctx, salida, 784, 0); // Sol5
    campanada(ctx, salida, 784, 0.9);
    return 2.8;
  },

  // Ding-dong de timbre de puerta, dos veces
  timbre: (ctx, salida) => {
    [0, 1.4].forEach((t) => {
      campanada(ctx, salida, 659, t); // Mi5
      campanada(ctx, salida, 523, t + 0.5); // Do5
    });
    return 3.2;
  },

  // Arpegio ascendente Do-Mi-Sol-Do
  melodia: (ctx, salida) => {
    [523, 659, 784, 1047].forEach((f, i) =>
      nota(ctx, salida, { frecuencia: f, inicio: i * 0.18, duracion: 0.5, tipo: 'triangle', volumen: 1 })
    );
    nota(ctx, salida, { frecuencia: 1047, inicio: 0.9, duracion: 0.9, tipo: 'triangle', volumen: 0.8 });
    return 2;
  },

  // Pitidos rápidos y agudos, tipo despertador
  alarma: (ctx, salida) => {
    for (let grupo = 0; grupo < 3; grupo++) {
      for (let i = 0; i < 4; i++) {
        nota(ctx, salida, {
          frecuencia: 1320,
          inicio: grupo * 0.8 + i * 0.12,
          duracion: 0.08,
          tipo: 'square',
          volumen: 0.9,
        });
      }
    }
    return 2.6;
  },

  // El pitido original: tres tonos cortos
  pitido: (ctx, salida) => {
    [0, 0.35, 0.7].forEach((t) =>
      nota(ctx, salida, { frecuencia: 880, inicio: t, duracion: 0.25, volumen: 1 })
    );
    return 1.2;
  },

  ninguno: () => 0,
};

let contexto = null;

const obtenerContexto = () => {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!contexto || contexto.state === 'closed') contexto = new AudioCtx();
  if (contexto.state === 'suspended') contexto.resume().catch(() => {});
  return contexto;
};

// ─── Canción propia (guardada en IndexedDB) ─────────────────────────────────

const BD_NOMBRE = 'lavadero-avisos';
const BD_ALMACEN = 'archivos';
const BD_CLAVE_CANCION = 'cancion';

let cancionEnMemoria = null; // { blob, url } de la canción ya leída

const abrirBD = () =>
  new Promise((resolve, reject) => {
    const peticion = indexedDB.open(BD_NOMBRE, 1);
    peticion.onupgradeneeded = () => peticion.result.createObjectStore(BD_ALMACEN);
    peticion.onsuccess = () => resolve(peticion.result);
    peticion.onerror = () => reject(peticion.error);
  });

const operacionBD = async (modo, accion) => {
  const bd = await abrirBD();
  return new Promise((resolve, reject) => {
    const tx = bd.transaction(BD_ALMACEN, modo);
    const peticion = accion(tx.objectStore(BD_ALMACEN));
    tx.oncomplete = () => { bd.close(); resolve(peticion?.result); };
    tx.onerror = () => { bd.close(); reject(tx.error); };
  });
};

/** Guarda la canción (File de un <input type="file">). Lanza Error con un mensaje para el usuario. */
export const guardarCancion = async (archivo) => {
  if (!archivo) throw new Error('No se ha elegido ningún archivo');
  if (!archivo.type.startsWith('audio/')) throw new Error('El archivo no es de audio (usa un MP3, M4A, WAV u OGG)');
  if (archivo.size > MAX_MB_CANCION * 1024 * 1024) {
    throw new Error(`La canción ocupa más de ${MAX_MB_CANCION} MB`);
  }
  // Comprobar que el navegador la puede reproducir
  await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(); };
    audio.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Este navegador no puede reproducir ese archivo')); };
    audio.src = url;
  });
  await operacionBD('readwrite', (almacen) => almacen.put(archivo, BD_CLAVE_CANCION));
  cancionEnMemoria = null;
};

export const borrarCancion = async () => {
  await operacionBD('readwrite', (almacen) => almacen.delete(BD_CLAVE_CANCION));
  cancionEnMemoria = null;
};

const leerCancion = async () => {
  if (cancionEnMemoria) return cancionEnMemoria;
  const blob = await operacionBD('readonly', (almacen) => almacen.get(BD_CLAVE_CANCION));
  if (!blob) return null;
  cancionEnMemoria = { blob, url: URL.createObjectURL(blob) };
  return cancionEnMemoria;
};

let audioActual = null;
let temporizadorCancion = null;

/** Para la canción que esté sonando (por ejemplo, al contestar el aviso). */
export const detenerTono = () => {
  clearTimeout(temporizadorCancion);
  if (audioActual) {
    audioActual.pause();
    audioActual = null;
  }
};

const reproducirCancion = async (volumen, inicio) => {
  const cancion = await leerCancion();
  if (!cancion) {
    // Sin canción guardada: suena la campana para no quedarse sin aviso
    reproducirTono('campana', volumen);
    return;
  }
  if (audioActual && !audioActual.paused) return; // ya está sonando

  detenerTono();
  const audio = new Audio(cancion.url);
  audio.volume = volumen;
  audioActual = audio;
  audio.addEventListener('loadedmetadata', () => {
    if (inicio > 0 && inicio < audio.duration) audio.currentTime = inicio;
  }, { once: true });
  await audio.play();

  // Como máximo SEGUNDOS_CANCION segundos, bajando el volumen en el último
  const pasos = 10;
  temporizadorCancion = setTimeout(() => {
    let paso = 0;
    const bajar = setInterval(() => {
      paso += 1;
      if (audioActual !== audio || paso >= pasos) {
        clearInterval(bajar);
        if (audioActual === audio) detenerTono();
        return;
      }
      audio.volume = volumen * (1 - paso / pasos);
    }, 100);
  }, (SEGUNDOS_CANCION - 1) * 1000);
};

/**
 * Reproduce un tono. Sin argumentos usa los ajustes guardados.
 * Devuelve false si el navegador no lo permite.
 */
export const reproducirTono = (tonoId, volumen) => {
  try {
    const ajustes = leerAjustesAviso();
    const id = tonoId ?? ajustes.tono;
    const vol = Math.min(1, Math.max(0, volumen ?? ajustes.volumen));
    if (id === 'ninguno' || vol === 0) return true;

    if (id === 'cancion') {
      reproducirCancion(vol, Number(ajustes.cancionInicio) || 0).catch(() => {});
      return true;
    }

    const patron = PATRONES[id] || PATRONES[AJUSTES_POR_DEFECTO.tono];

    const ctx = obtenerContexto();
    if (!ctx) return false;

    const salida = ctx.createGain();
    salida.gain.value = vol * 0.5; // margen para que varias notas juntas no saturen
    salida.connect(ctx.destination);
    const duracion = patron(ctx, salida);
    setTimeout(() => salida.disconnect(), (duracion + 0.5) * 1000);
    return true;
  } catch {
    return false;
  }
};

// Los navegadores bloquean el audio hasta el primer clic: con ese clic se activa
if (typeof window !== 'undefined') {
  const desbloquear = () => obtenerContexto();
  window.addEventListener('pointerdown', desbloquear, { once: true });
  window.addEventListener('keydown', desbloquear, { once: true });
}
