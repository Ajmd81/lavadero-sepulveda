/**
 * Tonos de los avisos de citas, generados con Web Audio (sin archivos de sonido).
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
  { id: 'ninguno', nombre: 'Sin sonido' },
];

export const AJUSTES_POR_DEFECTO = {
  tono: 'campana',
  volumen: 0.8, // 0 a 1
  repetir: true, // repetir cada 30 s mientras el aviso siga sin contestar
};

export const SEGUNDOS_REPETICION = 30;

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

/**
 * Reproduce un tono. Sin argumentos usa los ajustes guardados.
 * Devuelve false si el navegador no lo permite.
 */
export const reproducirTono = (tonoId, volumen) => {
  try {
    const ajustes = leerAjustesAviso();
    const id = tonoId ?? ajustes.tono;
    const vol = Math.min(1, Math.max(0, volumen ?? ajustes.volumen));
    const patron = PATRONES[id] || PATRONES[AJUSTES_POR_DEFECTO.tono];
    if (id === 'ninguno' || vol === 0) return true;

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
