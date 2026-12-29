// Panel: encargos, bandeja, cuentas y ficha. Los datos llegan del servidor a través de la página del CRM (Agencia.jsx).
{
const $ = s => document.querySelector(s), M = $('#m');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => (+n || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const trim = f => `${f.slice(0, 4)}-T${Math.ceil(+f.slice(5, 7) / 3)}`;
const dia = f => f.split('-').reverse().join('/');
const sec = id => SECTORES.find(s => s.id === id);
const limpio = t => String(t).replace(/\*\*|__/g, '').replace(/^#{1,6}\s+/gm, '').trim();

// S: qué se ve. D: lo escrito en los campos (sobrevive a cada pintado).
const S = { v: 'equipos', sector: null, quien: 'todos', abierto: null, edita: null, borrar: null, filtro: 'revisar', trim: trim(hoy()), msg: '', dirty: false };
const D = {};
const datos = { encargos: [], cuentas: {}, ficha: {}, refs: {} };
// Cliente del servidor que presta la página del CRM: ella pone la sesión y gestiona su caducidad.
let api = null; try { api = window.parent !== window ? window.parent.agenciaApi : null; } catch {}
let uso = null, job = null, guardado = 'cargando';

/* ---------- almacén ---------- */
const poner = async (id, obj) => {
  if (!api) throw { code: 'sin_api' };
  const n = (await api.put(`/agencia/encargos/${id}`, obj)).data, i = datos.encargos.findIndex(x => x.id === id);
  if (i < 0) datos.encargos.unshift(n); else datos.encargos[i] = n;
  delete datos.refs[id];
};
const quitar = async id => { await api.delete(`/agencia/encargos/${id}`); datos.encargos = datos.encargos.filter(x => x.id !== id); };
const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const sinId = ({ id, ...r }) => r;

const fallo = e => ({
  sin_api: 'Abre la agencia desde el menú del panel de administración.',
  SIN_CLAVE: 'Falta la clave de la API de Claude en el servidor (ANTHROPIC_API_KEY).',
  TOPE: `Has llegado al tope de hoy${uso ? ` (${uso.tope} trabajos)` : ''}. Mañana se pone a cero.`,
  IA_NO_DISPONIBLE: 'La IA no responde ahora mismo. Vuelve a intentarlo en un rato.'
}[e?.response?.data?.codigo || e?.code] || 'No ha salido bien. Vuelve a intentarlo.');
const mirarUso = async () => { try { uso = (await api.get('/agencia/estado')).data; } catch {} };

async function conectar() {
  if (!api) { guardado = 'error'; S.msg = fallo({ code: 'sin_api' }); return pintar(); }
  try {
    const [e, f] = await Promise.all([api.get('/agencia/encargos'), api.get('/agencia/ficha'), mirarUso()]);
    datos.encargos = e.data; datos.ficha = f.data || {}; guardado = 'si';
    if (!S.dirty) for (const [k] of CAMPOS) D['n_' + k] = datos.ficha[k] || '';
  } catch { guardado = 'error'; }
  suave();
}
// Los agentes no reciben nombres: trabajan con «reserva 12» o «factura 2026/001» y aquí se ve quién es.
async function traerRefs(id) {
  datos.refs[id] = [];
  try { datos.refs[id] = (await api.get(`/agencia/encargos/${id}/referencias`)).data; } catch {}
  if (S.abierto === id && datos.refs[id].length) suave();
}
async function traerCuentas(t) {
  if (!api || datos.cuentas[t] === 'cargando') return;
  datos.cuentas[t] = 'cargando';
  try { datos.cuentas[t] = (await api.get('/agencia/cuentas', { params: { anio: t.slice(0, 4), trimestre: t.slice(6) } })).data; }
  catch { datos.cuentas[t] = 'error'; }
  if (S.v === 'facturas') suave();
}
// Repinta por cambios de fuera, sin quitarle el campo a quien está escribiendo.
let pendiente = false;
function suave() { if (M.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { pendiente = true; cuenta(); } else pintar(); }
M.addEventListener('focusout', () => setTimeout(() => { if (pendiente && !M.contains(document.activeElement)) { pendiente = false; pintar(); } }, 250));

/* ---------- trabajo de los agentes ---------- */
const trabajar = (s, i, cuerpo, signal) => {
  const a = s.agentes[i];
  return api.post('/agencia/trabajar', { sector: s.id, agente: a[0], puesto: a[1], instrucciones: a[2], ...cuerpo }, { signal, timeout: 120000 }).then(r => r.data);
};
async function encargar() {
  const s = sec(S.sector), peticion = (D['e_' + s.id] || '').trim();
  if (job) return;
  if (!peticion) { S.msg = 'Escribe primero qué necesitas.'; return pintar(); }
  if (!api) { S.msg = fallo({ code: 'sin_api' }); return pintar(); }
  const quienes = S.quien === 'todos' ? [0, 1, 2, 3] : [+S.quien], partes = [];
  const j = job = { s, quienes, n: 0, ctl: new AbortController() };
  S.msg = ''; let error = '';
  for (const i of quienes) {
    const a = s.agentes[i]; j.n = partes.length; window.Oficina?.trabaja(s.id, i); pintar();
    try {
      const r = await trabajar(s, i, { equipo: quienes.length > 1, peticion, companeros: partes.map(p => ({ nombre: p.a, puesto: p.puesto, texto: p.t })) }, j.ctl.signal);
      partes.push({ a: a[0], i, puesto: a[1], t: limpio(r.texto) + (r.cortado ? '\n\n[Texto cortado: pide a este agente que lo termine]' : '') });
    } catch (e) { error = j.ctl.signal.aborted ? 'Encargo detenido.' : fallo(e); break; }
  }
  window.Oficina?.trabaja(null); job = null; await mirarUso();
  if (partes.length) {
    const id = nuevoId(), doc = { sector: s.id, peticion, partes, estado: 'revisar' };
    try { await poner(id, doc); } catch (e) { datos.encargos.unshift({ id, ...doc, creado: Date.now() }); error += ' No se ha podido guardar: copia el texto antes de salir.'; }
    D['e_' + s.id] = '';
    if (S.v === 'equipos') Object.assign(S, { v: 'bandeja', abierto: id });
  }
  S.msg = error; pintar();
}
async function corregir(e, k) {
  const p = e.partes[k], s = sec(e.sector), pide = (D['c_' + k] || '').trim();
  if (!pide || !api || job) return;
  job = { s, quienes: [p.i], n: 0, ctl: new AbortController(), corr: k }; window.Oficina?.trabaja(s.id, p.i); S.msg = ''; pintar();
  try {
    const r = await trabajar(s, p.i, { equipo: false, peticion: e.peticion, actual: p.t, cambios: pide }, job.ctl.signal);
    D['c_' + k] = ''; await guardarParte(e, k, limpio(r.texto));
  } catch (x) { S.msg = job.ctl.signal.aborted ? 'Corrección detenida.' : fallo(x); }
  job = null; window.Oficina?.trabaja(null); pintar();
}
async function guardarParte(e, k, t) {
  const n = { ...sinId(e), partes: e.partes.map((p, i) => i === k ? { ...p, t } : p) };
  await poner(e.id, n);
}
async function guardarFicha() {
  const o = {}; for (const [k] of CAMPOS) o[k] = (D['n_' + k] || '').trim();
  try { if (!api) throw { code: 'sin_api' }; await api.put('/agencia/ficha', o); datos.ficha = o; S.dirty = false; S.msg = 'Ficha guardada. Los 20 agentes ya la usan.'; } catch (e) { S.msg = fallo(e); }
  pintar();
}

/* ---------- vistas ---------- */
const area = (id, ph = '', filas = 4) => `<textarea id="${id}" rows="${filas}" placeholder="${esc(ph)}">${esc(D[id])}</textarea>`;
const campo = (id, n, x = '') => `<label class="f">${n}<input id="${id}" value="${esc(D[id])}" ${x}></label>`;
const aviso = () => (S.msg ? `<p class="aviso" role="status">${esc(S.msg)}</p>` : '') + (guardado === 'error' && api ? '<p class="aviso">No se han podido cargar los datos del servidor. Recarga la página.</p>' : '') + (uso && !uso.configurada ? `<p class="aviso">${fallo({ code: 'SIN_CLAVE' })}</p>` : '');
const tono = s => `style="--c:${s.color};--t:${s.texto}"`;

function vEquipos() {
  if (job && job.corr == null) return `<h2>${job.s.nombre} está trabajando</h2>${aviso()}<ol class="steps">${job.quienes.map((q, i) => `<li class="${i < job.n ? 'ok' : i === job.n ? 'now' : ''}">${cara(job.s.id, q)}${job.s.agentes[q][0]}: ${i < job.n ? 'terminado' : i === job.n ? 'trabajando…' : 'en espera'}</li>`).join('')}</ol><button data-a="parar">Detener</button>`;
  const s = sec(S.sector);
  if (!s) return `<h2>¿Qué necesita hoy el lavadero?</h2><p>Cinco equipos de cuatro agentes. Elige uno aquí o en la maqueta.</p>${aviso()}
    ${guardado === 'si' && !datos.ficha.contacto && !datos.ficha.horario ? '<div class="aviso">Los agentes ya conocen tus servicios y precios. Rellena la ficha con tu horario, contacto y ofertas para que no dejen huecos.<div class="row" style="margin-bottom:0"><button data-v="ficha">Rellenar la ficha</button></div></div>' : ''}
    <div class="eq">${SECTORES.map(s => `<button data-s="${s.id}" ${tono(s)}><b>${s.nombre}</b>${s.lema}</button>`).join('')}</div>${uso ? `<p class="nota" style="margin-top:20px">Hoy: ${uso.usadasHoy} de ${uso.tope} trabajos. Un encargo a todo el equipo cuenta como 4.</p>` : ''}`;
  return `<h2>${s.nombre}</h2><p>${s.lema}.</p>${aviso()}
    <label class="f" for="e_${s.id}">¿Qué necesitas?</label>${area('e_' + s.id, 'Cuéntalo con tus palabras o pega aquí el texto')}
    <p class="nota">Lo que escribas aquí sí llega a la IA. Quita antes nombres, teléfonos y correos de clientes.</p>
    <div class="row ideas">${s.ideas.map((t, i) => `<button data-idea="${i}">${t}</button>`).join('')}</div>
    <fieldset class="ag" ${tono(s)}><legend>¿Quién lo hace?</legend>
    <label><input type="radio" name="q" value="todos" ${S.quien === 'todos' ? 'checked' : ''}><span><b>Todo el equipo</b><span>Los cuatro, uno detrás de otro</span></span></label>
    ${s.agentes.map((a, i) => `<label><input type="radio" name="q" value="${i}" ${S.quien === String(i) ? 'checked' : ''}>${cara(s.id, i)}<span><b>${a[0]}</b><span>${a[1]}</span></span></label>`).join('')}</fieldset>
    <div class="row"><button class="main" data-a="encargar" ${job ? 'disabled' : ''}>Encargar</button><button data-a="todos">Cambiar de equipo</button></div>`;
}
function vBandeja() {
  const e = datos.encargos.find(x => x.id === S.abierto);
  if (e) {
    const s = sec(e.sector);
    if (api && !datos.refs[e.id]) traerRefs(e.id);
    const refs = datos.refs[e.id] || [];
    return `<div class="row" style="margin-top:0"><button data-a="lista">Volver a la bandeja</button></div><h2>${esc(e.peticion.slice(0, 120))}${e.peticion.length > 120 ? '…' : ''}</h2>
    <p class="nota">${s.nombre}, ${new Date(e.creado).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })}. ${e.estado === 'aprobado' ? 'Aprobado.' : 'Pendiente de tu visto bueno.'}</p>${aviso()}
    ${refs.length ? `<h3>Quién es quién</h3><dl class="cat">${refs.map(r => `<dt>${esc(r.referencia[0].toUpperCase() + r.referencia.slice(1))}</dt><dd>${esc(r.quien)}</dd>`).join('')}</dl><p class="nota">Solo lo ves tú: la IA no recibe estos nombres.</p>` : ''}
    ${e.partes.map((p, k) => `<section class="parte"><h3>${cara(e.sector, p.i)}${esc(p.a)}: ${esc(p.puesto.toLowerCase())}</h3>${S.edita === k
      ? `<label class="nota" for="t_${k}">Edita el texto</label>${area('t_' + k, '', 12)}<div class="row"><button class="main" data-a="okparte" data-k="${k}">Guardar cambios</button><button data-a="noparte">Cancelar</button></div>`
      : `<p class="txt">${esc(p.t)}</p><div class="row"><button data-a="copiar" data-k="${k}">Copiar</button><button data-a="editar" data-k="${k}">Editar</button></div>
         <label class="f">Pedir un cambio a ${esc(p.a)}<input id="c_${k}" value="${esc(D['c_' + k])}" placeholder="Más corto, más formal…"></label>
         ${job?.corr === k ? '<div class="row"><button disabled>Corrigiendo…</button><button data-a="parar">Detener</button></div>' : `<button data-a="corregir" data-k="${k}" ${job ? 'disabled' : ''}>Pedir cambio</button>`}`}</section>`).join('')}
    <div class="row parte">${e.estado === 'aprobado' ? '<button data-a="estado">Volver a pendiente</button>' : '<button class="main" data-a="estado">Aprobar</button>'}<button class="mal" data-a="borrarE">${S.borrar === e.id ? 'Sí, borrar para siempre' : 'Borrar'}</button></div>`;
  }
  const q = (D.busca || '').toLowerCase(), l = datos.encargos.filter(x => x.estado === S.filtro && (!q || JSON.stringify([x.peticion, x.partes]).toLowerCase().includes(q)));
  return `<h2>Bandeja</h2><p>Los agentes preparan; tú revisas, copias y envías.</p>${aviso()}
    <label class="f">Mostrar<select id="filtro"><option value="revisar" ${S.filtro === 'revisar' ? 'selected' : ''}>Por revisar</option><option value="aprobado" ${S.filtro === 'aprobado' ? 'selected' : ''}>Aprobados</option></select></label>
    ${campo('busca', 'Buscar', 'type="search"')}
    ${l.map(x => `<button class="item" data-e="${esc(x.id)}"><b>${esc(x.peticion.slice(0, 110))}</b><small>${sec(x.sector).nombre}, ${new Date(x.creado).toLocaleDateString('es-ES')}, ${x.partes.length === 1 ? esc(x.partes[0].a) : 'equipo'}</small></button>`).join('') || `<p>${guardado === 'cargando' ? 'Cargando…' : q ? 'Nada coincide con la búsqueda.' : S.filtro === 'revisar' ? 'No hay nada por revisar. Haz un encargo en Equipos y aparecerá aquí.' : 'Todavía no has aprobado ningún trabajo.'}</p>`}`;
}
function vFacturas() {
  const [a, q] = trim(hoy()).split('-T').map(Number), ts = Array.from({ length: 8 }, (_, i) => { const n = a * 4 + q - 1 - i; return `${Math.floor(n / 4)}-T${n % 4 + 1}`; });
  const c = datos.cuentas[S.trim];
  const cab = `<h2>Cuentas del trimestre</h2><p>Lo que hay apuntado en tu programa. El equipo de Facturas trabaja con estos mismos datos.</p>${aviso()}
    <label class="f">Trimestre<select id="trim">${ts.map(t => `<option ${t === S.trim ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  if (!c) { traerCuentas(S.trim); return cab + '<p>Cargando…</p>'; }
  if (c === 'cargando') return cab + '<p>Cargando…</p>';
  if (c === 'error') return cab + '<p class="aviso">No se han podido cargar las cuentas.</p><button data-a="cuentas">Reintentar</button>';
  const t = c.trimestre, dif = t.liquidacionIva, cat = Object.entries(t.gastosPorCategoria), corte = hoy();
  const lista = (l, vacio) => l.map(f => `<div class="fac dos"><div><b>${esc(f.nombre || 'Sin nombre')}</b><small>${f.numero ? `N.º ${esc(f.numero)}, ` : ''}${f.fecha ? dia(f.fecha) : 'sin fecha'}${f.vence ? (f.vence < corte ? `. <strong class="venc">Venció el ${dia(f.vence)}</strong>` : `. Vence el ${dia(f.vence)}`) : ''}</small></div><div class="n">${eur(f.total)}</div></div>`).join('') || `<p>${vacio}</p>`;
  return `${cab}
    <div class="kpi">${dif < 0 ? 'IVA a compensar' : 'IVA a ingresar'}<b>${eur(Math.abs(dif))}</b><dl><dt>Ingresos sin IVA</dt><dd>${eur(t.ingresosBase)}</dd><dt>Compras con factura, sin IVA</dt><dd>${eur(t.facturasRecibidasBase)}</dd><dt>Otros gastos</dt><dd>${eur(t.otrosGastos)}</dd><dt>IVA cobrado</dt><dd>${eur(t.ivaRepercutido)}</dd><dt>IVA soportado</dt><dd>${eur(t.ivaSoportado)}</dd></dl></div>
    <p class="nota">Mismo cálculo que en Resumen financiero. Es orientativo: la cifra buena la da tu gestoría.</p>
    ${cat.length ? `<h3>En qué se ha gastado</h3><dl class="cat">${cat.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${eur(v)}</dd>`).join('')}</dl>` : ''}
    <h3>Sin cobrar (${c.cobros.length})</h3>${lista(c.cobros, 'No hay facturas por cobrar.')}
    <h3>Sin pagar a proveedores (${c.pagos.length})</h3>${lista(c.pagos, 'No hay facturas por pagar.')}`;
}
const vFicha = () => `<h2>Ficha del lavadero</h2><p>Todos los agentes la leen antes de trabajar. Cuanto más completa, menos huecos dejarán.</p>${aviso()}
  ${CAMPOS.map(([k, n, f]) => f > 1 ? `<label class="f">${n}${area('n_' + k, '', f)}</label>` : campo('n_' + k, n)).join('')}<button class="main" data-a="guardarN">Guardar ficha</button>
  <p class="nota" style="margin-top:28px">Modelos 3D de la maqueta. Coche: <a href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept" target="_blank" rel="noopener">Car Concept</a>, de Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, modificado. Personas: <a href="https://github.com/c-frame/valid-avatars-glb" target="_blank" rel="noopener">biblioteca VALID</a>, © 2022 Tiffany Do, licencia MIT.</p>`;

function cuenta() {
  const n = datos.encargos.filter(e => e.estado === 'revisar').length;
  document.querySelectorAll('nav button').forEach(b => { b.setAttribute('aria-current', b.dataset.v === S.v); if (b.dataset.v === 'bandeja') b.textContent = n ? `Bandeja (${n})` : 'Bandeja'; });
}
let ultima = '';
function pintar() {
  const cual = [S.v, S.sector, S.abierto].join(), y = M.scrollTop;
  M.innerHTML = { equipos: vEquipos, bandeja: vBandeja, facturas: vFacturas, ficha: vFicha }[S.v]();
  M.scrollTop = cual === ultima ? y : 0;
  if (cual === ultima && S.msg && S.msg !== S.dicho) M.querySelector('.aviso')?.scrollIntoView({ block: 'center' });
  S.dicho = S.msg; ultima = cual; cuenta();
}
function ir(o) { Object.assign(S, { msg: '', borrar: null, edita: null }, o); if ('sector' in o) { S.quien = o.quien ?? 'todos'; window.Oficina?.enfoca(o.sector); } pintar(); }
let caras = {};
const cara = (s, i) => caras[s] ? `<img class="cara" src="${caras[s][i]}" alt="">` : '';
window.Panel = { retratos: f => { caras = f; suave(); }, sector: (id, i) => ir({ v: 'equipos', sector: id, quien: i == null ? 'todos' : String(i) }), todo: () => ir({ v: 'equipos', sector: null }), estado: S };

/* ---------- acciones ---------- */
async function copiar(t, b) { try { await navigator.clipboard.writeText(t); b.textContent = 'Copiado'; setTimeout(() => { if (b.isConnected) b.textContent = 'Copiar'; }, 1600); } catch { S.msg = 'El navegador no deja copiar. Selecciona el texto a mano.'; pintar(); } }

document.addEventListener('click', async ev => {
  const b = ev.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset, e = datos.encargos.find(x => x.id === S.abierto), k = +d.k;
  if (b.id === 'over') return ir({ v: S.v, sector: null });
  if (d.v) { if (d.v === 'facturas') datos.cuentas = {}; return ir({ v: d.v, abierto: null }); }
  if (d.s) return ir({ sector: d.s });
  if (d.e) return ir({ abierto: d.e });
  if (d.idea) { D['e_' + S.sector] = sec(S.sector).ideas[+d.idea]; pintar(); const t = $('#e_' + S.sector); t.focus(); const p = t.value.indexOf('('); if (p >= 0) t.setSelectionRange(p, t.value.length); return; }
  try {
    switch (d.a) {
      case 'encargar': return encargar();
      case 'todos': return ir({ sector: null });
      case 'parar': return job?.ctl.abort();
      case 'lista': return ir({ abierto: null });
      case 'copiar': return copiar(e.partes[k].t, b);
      case 'editar': S.edita = k; D['t_' + k] = e.partes[k].t; return pintar();
      case 'noparte': S.edita = null; return pintar();
      case 'okparte': await guardarParte(e, k, D['t_' + k]); S.edita = null; return pintar();
      case 'corregir': return corregir(e, k);
      case 'estado': await poner(e.id, { ...sinId(e), estado: e.estado === 'aprobado' ? 'revisar' : 'aprobado' }); return ir({ abierto: null });
      case 'borrarE': if (S.borrar !== e.id) { S.borrar = e.id; return pintar(); } await quitar(e.id); return ir({ abierto: null });
      case 'cuentas': delete datos.cuentas[S.trim]; return pintar();
      case 'guardarN': return guardarFicha();
    }
  } catch (x) { S.msg = fallo(x); pintar(); }
});
M.addEventListener('input', ev => {
  const t = ev.target;
  if (t.name === 'q') { S.quien = t.value; window.Oficina?.elige(S.sector, t.value === 'todos' ? null : +t.value); return; }
  if (t.id === 'filtro') { S.filtro = t.value; return pintar(); }
  if (t.id === 'trim') { S.trim = t.value; return pintar(); }
  D[t.id] = t.value;
  if (t.id.startsWith('n_')) S.dirty = true;
  if (t.id === 'busca') { const p = t.selectionStart; pintar(); const n = $('#busca'); n.focus(); n.setSelectionRange(p, p); }
});

/* ---------- arranque ---------- */
pintar(); conectar();
const pc = $('#pc');
if (document.fullscreenEnabled) {
  pc.hidden = false;
  pc.onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
  document.addEventListener('fullscreenchange', () => { pc.textContent = document.fullscreenElement ? 'Salir de pantalla completa' : 'Pantalla completa'; });
}
}
