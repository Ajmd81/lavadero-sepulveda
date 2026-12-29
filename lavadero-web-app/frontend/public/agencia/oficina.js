// Maqueta 3D: cinco salas con cuatro personas cada una y la zona de lavado a mano en el centro.
{
const cv = document.querySelector('#c'), stage = document.querySelector('#stage'), wait = document.querySelector('#wait'), over = document.querySelector('#over'), tags = document.querySelector('#tags');
let R = null;
try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); }
catch { wait.textContent = 'Este navegador no puede mostrar la maqueta 3D. Los equipos funcionan igual desde el panel.'; }
if (R) {
const T = THREE, quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
R.outputEncoding = T.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
const E = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .5, 200);
E.add(new T.HemisphereLight(0xffffff, 0x8fd8e0, .72));
const sol = new T.DirectionalLight(0xfff3dc, .85); sol.position.set(-14, 26, 16); sol.castShadow = true;
sol.shadow.mapSize.set(2048, 2048); sol.shadow.radius = 3; sol.shadow.bias = -.0006; sol.shadow.normalBias = .03;
Object.assign(sol.shadow.camera, { left: -22, right: 22, top: 20, bottom: -20, near: 1, far: 70 }); E.add(sol);

const mats = {};
const mat = (c, o) => { const k = c + JSON.stringify(o || 0); return mats[k] ??= new T.MeshStandardMaterial({ color: new T.Color(c).convertSRGBToLinear(), roughness: .62, ...o }); };
const pon = (p, g, m, x = 0, y = 0, z = 0, sombra = true) => { const q = new T.Mesh(g, typeof m === 'string' ? mat(m) : m); q.position.set(x, y, z); q.castShadow = sombra; q.receiveShadow = true; p.add(q); return q; };
const caja = (w, h, d) => new T.BoxGeometry(w, h, d);
const geos = {};
function suaveCaja(w, h, d, r) { // caja de cantos redondeados, centrada
  return geos[[w, h, d, r]] ??= (() => {
    const s = new T.Shape(), a = w / 2 - r, b = h / 2 - r, i = Math.min(r, d / 2) * .6, rr = r - i > .01 ? r - i : .01;
    s.absarc(a, b, rr, 0, Math.PI / 2); s.absarc(-a, b, rr, Math.PI / 2, Math.PI); s.absarc(-a, -b, rr, Math.PI, Math.PI * 1.5); s.absarc(a, -b, rr, Math.PI * 1.5, Math.PI * 2);
    const g = new T.ExtrudeGeometry(s, { depth: d - 2 * i, bevelEnabled: true, bevelSize: i, bevelThickness: i, bevelSegments: 4, curveSegments: 8 }); g.translate(0, 0, -(d - 2 * i) / 2); return g;
  })();
}
function lamina(w, h, px, dibuja) {
  const c = document.createElement('canvas'); c.width = w * px; c.height = h * px; const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
  const pinta = () => { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); dibuja(g, c.width, c.height); t.needsUpdate = true; pedir(); };
  pinta(); document.fonts?.load('800 40px Rubik').then(pinta).catch(() => {});
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, roughness: .7, transparent: true }));
}
const rotulo = (txt, w, h, tinta, fondo) => lamina(w, h, 128, (g, W, H) => {
  if (fondo) { g.fillStyle = fondo; g.fillRect(0, 0, W, H); }
  let s = H * .68; do { g.font = `800 ${s}px Rubik,sans-serif`; s -= 2; } while (g.measureText(txt).width > W * .94);
  g.fillStyle = tinta; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H * .54);
});
const claro = (c, k) => '#' + new T.Color(c).lerp(new T.Color('#ffffff'), k).getHexString();
const oscuro = (c, k) => '#' + new T.Color(c).lerp(new T.Color('#07303a'), k).getHexString();

let sucio = true; function pedir() { sucio = true; }
const gente = {}, salas = {};

// Aspecto de cada persona, en el orden de datos.js: piel, pelo, peinado, detalles (g gafas, b barba, p pendientes, c cascos).
const LOOK = {
  facturas: [['#f0c3a0', '#3a2418', 'mono', 'gp'], ['#d79a72', '#1f1713', 'corto', 'b'], ['#f3cdb0', '#a8502a', 'melena', 'p'], ['#e8b592', '#9a9a98', 'corto', 'g']],
  correo: [['#f5d0b5', '#d9a441', 'coleta', 'p'], ['#8d5a3c', '#17110f', 'rizado', 'c'], ['#dba27c', '#2a1a14', 'largo', ''], ['#efc09c', '#5a3a26', 'calvo', 'b']],
  marketing: [['#a86f4b', '#1c1310', 'rizado', 'p'], ['#f2c7a6', '#7a4a28', 'tupe', ''], ['#f5d3ba', '#5b2f1c', 'largo', 'g'], ['#d9a079', '#241a15', 'tupe', 'b']],
  publicidad: [['#e9b795', '#1f1613', 'melena', 'gp'], ['#f3caac', '#b5622f', 'corto', 'b'], ['#c98d64', '#6b2140', 'mono', 'p'], ['#7a4c33', '#15100e', 'corto', 'g']],
  redes: [['#f4cfb3', '#e0b04f', 'largo', ''], ['#dca37d', '#2b1c15', 'rizado', ''], ['#efc3a2', '#2a1a16', 'coleta', 'cp'], ['#f1c6a4', '#6a4327', 'tupe', 'g']]
};
const tramo = (p, a, b, r, c, r2 = r) => { // cilindro con puntas redondas entre dos puntos
  const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), m = pon(p, new T.CylinderGeometry(r2, r, d.length(), 14), c);
  m.position.copy(A).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  pon(p, new T.SphereGeometry(r, 14, 10), c, ...a); pon(p, new T.SphereGeometry(r2, 14, 10), c, ...b);
};
const bola = (p, c, x, y, z, a, b = a, d = a) => { const m = pon(p, new T.SphereGeometry(1, 24, 18), c, x, y, z); m.scale.set(a, b, d); return m; };
function persona(p, color, id, i, x, z) {
  const g = new T.Group(); g.position.set(x, .2, z); g.scale.setScalar(1.3); p.add(g);
  const [piel, pelo, corte, ex] = LOOK[id][i], ropa = [color, oscuro(color, .4), '#ffffff', claro(color, .45)][i], pant = ['#24425c', '#3b3f46', '#24425c', '#5b4a3c'][i], sombra = '#' + new T.Color(piel).lerp(new T.Color('#8a3b22'), .28).getHexString();
  // silla
  pon(g, suaveCaja(.8, .1, .72, .05), '#07303a', 0, .46, -.02); pon(g, suaveCaja(.74, .72, .1, .05), '#07303a', 0, 1, -.4); pon(g, new T.CylinderGeometry(.05, .05, .4, 10), '#8aa7ae', 0, .26, 0); pon(g, new T.CylinderGeometry(.3, .34, .06, 20), '#8aa7ae', 0, .06, 0);
  // piernas y zapatos
  for (const s of [-1, 1]) { tramo(g, [s * .17, .6, 0], [s * .19, .58, .5], .135, pant, .115); tramo(g, [s * .19, .58, .5], [s * .19, .14, .52], .11, pant, .085); bola(g, '#ffffff', s * .19, .08, .6, .1, .075, .18); }
  // tronco, cuello y ropa
  bola(g, ropa, 0, .72, 0, .33, .24, .24); const tr = pon(g, new T.CylinderGeometry(.35, .3, .52, 24), ropa, 0, .96, 0); tr.scale.z = .66; bola(g, ropa, 0, 1.2, 0, .37, .16, .235);
  tramo(g, [0, 1.25, 0], [0, 1.45, .01], .1, piel); const cu = pon(g, new T.TorusGeometry(.125, .035, 10, 24), i === 2 ? color : '#ffffff', 0, 1.33, .01); cu.rotation.x = Math.PI / 2 + .2;
  if (i % 2 === 0) { pon(g, caja(.025, .34, .01), '#07303a', -.055, 1.12, .235).rotation.z = .16; pon(g, caja(.025, .34, .01), '#07303a', .055, 1.12, .235).rotation.z = -.16; pon(g, suaveCaja(.15, .19, .02, .03), i === 2 ? color : '#ffffff', 0, .9, .235); }
  // brazos: el antebrazo gira en el codo al teclear
  const manos = [-1, 1].map(s => {
    tramo(g, [s * .36, 1.2, 0], [s * .45, .93, .16], .105, ropa, .09);
    const b = new T.Group(); b.position.set(s * .45, .93, .16); g.add(b);
    tramo(b, [0, 0, 0], [-s * .1, .01, .2], .075, piel, .065); tramo(b, [-s * .1, .01, .2], [-s * .2, 0, .42], .062, piel, .05); bola(b, piel, -s * .22, 0, .49, .075, .045, .1); return b;
  });
  // cabeza
  const cab = new T.Group(); cab.position.y = 1.42; g.add(cab);
  bola(cab, piel, 0, .33, 0, .29, .35, .3); bola(cab, piel, 0, .17, .05, .2, .18, .21);
  for (const s of [-1, 1]) { bola(cab, piel, s * .29, .31, 0, .05, .08, .055); bola(cab, sombra, s * .15, .22, .235, .055, .035, .03).castShadow = false; }
  const ojos = [-1, 1].map(s => {
    const o = new T.Group(); o.position.set(s * .105, .35, .262); o.rotation.y = s * .3; cab.add(o);
    bola(o, '#ffffff', 0, 0, 0, .052, .042, .022); bola(o, ex.includes('g') ? '#2d5f3a' : '#4a2c18', 0, 0, .014, .028, .03, .014); bola(o, '#0b0b0b', 0, 0, .023, .014, .016, .008); return o;
  });
  for (const s of [-1, 1]) { const c = pon(cab, suaveCaja(.12, .024, .03, .01), oscuro(pelo, .15), s * .11, .44, .268); c.rotation.set(0, s * .35, -s * .1); }
  bola(cab, sombra, 0, .27, .31, .032, .035, .04); bola(cab, piel, 0, .31, .3, .024, .06, .03);
  const bo = pon(cab, new T.TorusGeometry(.075, .014, 8, 20, Math.PI), '#a63d3a', 0, .175, .262, false); bo.rotation.set(-.15, 0, Math.PI);
  if (ex.includes('b')) { const b = pon(cab, new T.SphereGeometry(1, 28, 14, 0, Math.PI * 2, Math.PI * .6, Math.PI * .4), pelo, 0, .27, .03); b.scale.set(.285, .335, .27); bola(cab, pelo, 0, .215, .285, .085, .018, .03); }
  // pelo
  const casco = (a, alto, inc) => { const h = pon(cab, new T.SphereGeometry(1, 30, 16, 0, Math.PI * 2, 0, alto), pelo, 0, .37, -.03); h.scale.set(.325 * a, .36 * a, .335 * a); h.rotation.x = inc; };
  if (corte === 'calvo') { for (const s of [-1, 1]) bola(cab, pelo, s * .265, .33, -.08, .04, .11, .12); bola(cab, pelo, 0, .3, -.24, .22, .13, .08); }
  else casco(1, 1.62, -.42);
  if (corte === 'tupe') { [[-.12, .14], [.02, .17], [.14, .13]].forEach(([a, r]) => bola(cab, pelo, a, .67, .15, r, .1, .14)); }
  if (corte === 'corto') { const f = bola(cab, pelo, .05, .63, .14, .22, .075, .13); f.rotation.z = -.15; }
  if (corte === 'rizado') for (let k = 0; k < 34; k++) { const a = k * 2.4, h = 1 - k / 34 * 1.05, r = Math.sqrt(1 - Math.min(1, h * h)); const cz = Math.cos(a) * r; if (cz > .55 && h < .55) continue; bola(cab, pelo, Math.sin(a) * r * .33, .39 + h * .34, cz * .33 - .04, .1); }
  if (corte === 'largo' || corte === 'melena') { const l = corte === 'largo' ? .42 : .26; pon(cab, suaveCaja(.58, l + .3, .2, .1), pelo, 0, .36 - l / 2, -.2); for (const s of [-1, 1]) { const m = bola(cab, pelo, s * .285, .36 - l / 2.4, -.02, .07, l / 2 + .13, .13); m.rotation.z = s * .06; } }
  if (corte === 'largo' || corte === 'melena' || corte === 'coleta') { const f = bola(cab, pelo, -.1, .6, .16, .2, .07, .12); f.rotation.z = .35; }
  if (corte === 'coleta') { bola(cab, color, 0, .52, -.36, .07); tramo(cab, [0, .5, -.42], [0, .05, -.46], .12, pelo, .05); }
  if (corte === 'mono') { bola(cab, pelo, 0, .8, -.12, .15, .14, .15); }
  // detalles
  if (ex.includes('g')) { for (const s of [-1, 1]) pon(cab, new T.TorusGeometry(.078, .011, 8, 26), '#20262b', s * .105, .35, .3, false).rotation.y = s * .22; pon(cab, caja(.05, .012, .012), '#20262b', 0, .36, .32, false); for (const s of [-1, 1]) pon(cab, caja(.012, .012, .27), '#20262b', s * .235, .37, .16, false).rotation.y = -s * .36; }
  if (ex.includes('p')) for (const s of [-1, 1]) bola(cab, '#ffc21a', s * .305, .21, .02, .025);
  if (ex.includes('c')) { const a = pon(cab, new T.TorusGeometry(.4, .028, 10, 30, Math.PI), '#07303a', 0, .37, -.03); a.scale.x = .9; for (const s of [-1, 1]) { const o = pon(cab, new T.CylinderGeometry(.095, .095, .07, 20), color, s * .355, .33, -.01); o.rotation.z = Math.PI / 2; } }
  const halo = pon(g, new T.TorusGeometry(.72, .05, 8, 36), new T.MeshBasicMaterial({ color: 0xffffff }), 0, .06, 0, false); halo.rotation.x = Math.PI / 2; halo.visible = false;
  return { g, cab, ojos, manos, halo, color, fase: Math.random() * 6, trabaja: false };
}
function mesa(p, x, z, color) {
  const g = new T.Group(); g.position.set(x, .2, z + .1); g.scale.set(1.12, 1.38, 1.1); p.add(g);
  pon(g, suaveCaja(2, .07, .9, .03), '#ffffff', 0, .82, 0);
  for (const s of [-.86, .86]) pon(g, caja(.08, .8, .7), oscuro(color, .3), s, .4, 0);
  const t = pon(g, suaveCaja(.56, .28, .03, .03), '#2b3338', 0, 1.02, -.02); t.rotation.x = -.22;
  pon(g, new T.CircleGeometry(.04, 16), color, 0, 1.02, .005, false).rotation.x = -.22;
  pon(g, caja(.56, .015, .28), '#aab4b8', 0, .865, -.18);
  pon(g, new T.CylinderGeometry(.08, .07, .17, 14), color, -.72, .95, .1);
}
function adorno(id, p, c) { // el objeto que explica la sala
  const g = new T.Group(); p.add(g);
  if (id === 'facturas') {
    const h = lamina(1.25, 1.6, 128, (k, W, H) => { k.fillStyle = '#fff'; k.beginPath(); k.moveTo(0, 0); k.lineTo(W, 0); k.lineTo(W, H * .94); for (let i = 10; i >= 0; i--) k.lineTo(W * i / 10, H * (i % 2 ? 1 : .94)); k.fill(); k.fillStyle = '#07303a'; k.font = `800 ${H * .1}px Rubik,sans-serif`; k.fillText('FACTURA', W * .1, H * .16); k.fillStyle = '#8aa7ae'; for (let i = 0; i < 5; i++) { k.fillRect(W * .1, H * (.26 + i * .09), W * (.4 + .06 * (i % 3)), H * .03); k.fillRect(W * .72, H * (.26 + i * .09), W * .18, H * .03); } k.fillStyle = '#f0442f'; k.fillRect(W * .1, H * .76, W * .8, H * .1); });
    h.position.set(-3.05, 1.35, -2.9); h.rotation.set(-.12, .2, .05); h.castShadow = true; h.material.side = T.DoubleSide; g.add(h);
    [[3, .5, 5], [3.5, 0, 3], [2.95, -.35, 2]].forEach(([x, z, n]) => { for (let i = 0; i < n; i++) pon(g, new T.CylinderGeometry(.24, .24, .1, 22), i % 2 ? '#e09a00' : '#ffd65c', x + .25, .27 + i * .11, z - 2.6); });
  }
  if (id === 'correo') { g.position.set(-3, 1.25, -2.7); g.rotation.y = .3; pon(g, suaveCaja(1.7, 1.15, .22, .08), '#ffffff'); const s = new T.Shape([new T.Vector2(-.76, .5), new T.Vector2(.76, .5), new T.Vector2(0, -.15)]); pon(g, new T.ExtrudeGeometry(s, { depth: .05, bevelEnabled: false }), '#d5e6fb', 0, 0, .11); pon(g, new T.CylinderGeometry(.17, .17, .07, 20), '#f0442f', 0, -.12, .18).rotation.x = Math.PI / 2; }
  if (id === 'marketing') { g.position.set(-2.9, 1.35, -2.4); g.rotation.set(0, -.5, .2); const k = pon(g, new T.CylinderGeometry(.68, .2, 1.25, 28, 1, true), new T.MeshStandardMaterial({ color: 0xffffff, side: T.DoubleSide, roughness: .6 }), .3); k.rotation.z = -Math.PI / 2; const q = pon(g, new T.CylinderGeometry(.22, .22, .4, 20), '#ffc21a', -.5); q.rotation.z = Math.PI / 2; pon(g, suaveCaja(.16, .6, .16, .05), '#07303a', -.35, -.4); }
  if (id === 'publicidad') { for (const s of [-.6, .6]) pon(g, caja(.1, 1.3, .1), '#07303a', -3 + s, .8, -2.85); pon(g, suaveCaja(1.9, 1.15, .12, .05), '#ffffff', -3, 1.75, -2.8); const a = lamina(1.75, 1, 128, (k, W, H) => { k.fillStyle = '#ffc21a'; k.fillRect(0, 0, W, H); k.fillStyle = '#07303a'; k.textAlign = 'center'; k.font = `800 ${H * .3}px Rubik,sans-serif`; k.fillText('¡Como', W / 2, H * .42); k.fillText('nuevo!', W / 2, H * .74); }); a.position.set(-3, 1.75, -2.72); g.add(a); }
  if (id === 'redes') { g.position.set(-3, 1.3, -2.6); g.rotation.y = .3; pon(g, suaveCaja(1.05, 1.95, .14, .16), '#07303a'); pon(g, suaveCaja(.92, 1.72, .04, .1), '#ffffff', 0, 0, .07); const s = new T.Shape(); s.moveTo(0, -.3); s.bezierCurveTo(-.55, .05, -.32, .42, 0, .17); s.bezierCurveTo(.32, .42, .55, .05, 0, -.3); pon(g, new T.ExtrudeGeometry(s, { depth: .14, bevelEnabled: true, bevelSize: .03, bevelThickness: .03 }), '#f0442f', 0, .1, .1); pon(g, caja(.6, .07, .02), '#8aa7ae', 0, -.45, .1); pon(g, caja(.4, .07, .02), '#8aa7ae', -.1, -.6, .1); }
}
function planta(p, x, z) { pon(p, new T.CylinderGeometry(.27, .2, .42, 16), '#ffffff', x, .42, z); [[0, .95, 0, .34], [-.2, .8, .1, .25], [.2, .82, -.05, .27]].forEach(([a, b, c, r]) => pon(p, new T.SphereGeometry(r, 14, 10), '#22a35a', x + a, b, z + c)); }

for (const s of SECTORES) {
  const g = new T.Group(); g.position.set(s.x, 0, s.z); g.userData.s = s.id; E.add(g);
  pon(g, suaveCaja(9, .5, 8, .2), '#ffffff', 0, -.06, 0); pon(g, caja(8.5, .04, 7.5), claro(s.color, .55), 0, .2, 0);
  pon(g, suaveCaja(8.7, 2.9, .22, .1), s.color, 0, 1.6, -3.75); pon(g, suaveCaja(.22, 1.3, 7.4, .1), s.color, -4.3, .8, 0);
  const r = rotulo(s.nombre, 5.2, .95, s.texto); r.position.set(1, 2.35, -3.61); r.receiveShadow = true; g.add(r);
  gente[s.id] = s.agentes.map((a, i) => { const x = i % 2 ? 2.35 : -1.1, z = i < 2 ? -1.7 : 1.35; mesa(g, x, z + 1, s.color); const b = persona(g, s.color, s.id, i, x, z); b.g.userData.i = i; return b; });
  adorno(s.id, g, s.color); planta(g, 3.75, 3.1); salas[s.id] = g;
}

/* zona de lavado a mano */
const L = new T.Group(); L.position.set(0, 0, 5); E.add(L);
pon(L, suaveCaja(9, .5, 8, .2), '#ffffff', 0, -.06, 0); pon(L, caja(8.5, .04, 7.5), mat('#7b8a8e', { roughness: .45 }), 0, .2, 0);
{ // reflejos suaves para la chapa y los cristales
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d'), d = g.createLinearGradient(0, 0, 0, 256);
  [[0, '#9fb9c4'], [.36, '#c2dde4'], [.49, '#f2fbfc'], [.51, '#56656b'], [1, '#20282c']].forEach(([a, b]) => d.addColorStop(a, b)); g.fillStyle = d; g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#ffffff'; for (const x of [20, 150, 276, 406]) g.fillRect(x, 34, 84, 26); g.fillRect(0, 6, 512, 10); g.fillStyle = '#3d4a50'; for (const x of [118, 246, 374, 502]) g.fillRect(x, 74, 10, 54);
  const t = new T.CanvasTexture(c); t.mapping = T.EquirectangularReflectionMapping; t.encoding = T.sRGBEncoding; const p = new T.PMREMGenerator(R); L.userData.env = p.fromEquirectangular(t).texture; p.dispose(); t.dispose();
}
const brillo = (c, o) => new T.MeshStandardMaterial({ color: new T.Color(c).convertSRGBToLinear(), envMap: L.userData.env, roughness: .16, metalness: .25, envMapIntensity: .8, ...o });
const cromo = brillo('#dfe6e8', { metalness: .9, roughness: .22 }), agua = brillo('#5f7075', { roughness: .04, metalness: .3, transparent: true, opacity: .55 });
[[-.4, 2.9, 3.3, .8], [2.9, 1.6, 1.1, 1.3], [-3, -2.2, 1, .7]].forEach(([x, z, a, b]) => { const q = pon(L, new T.CircleGeometry(1, 40), agua, x, .226, z, false); q.rotation.x = -Math.PI / 2; q.scale.set(a, b, 1); });
pon(L, caja(7.2, .012, .3), '#2b3338', 0, .222, 2.35, false); for (let i = 0; i < 40; i++) pon(L, caja(.05, .014, .24), '#8aa7ae', -3.5 + i * .18, .226, 2.35, false); // desagüe
{ // pared de azulejo, rótulo y estantería
  const w = lamina(8.5, 3, 64, (g, W, H) => { g.fillStyle = '#dfeaec'; g.fillRect(0, 0, W, H); g.fillStyle = '#fbfefe'; for (let y = 0; y < 10; y++) for (let x = -1; x < 15; x++) g.fillRect(x * W / 14 + (y % 2) * W / 28 + 1.5, y * H / 10 + 1.5, W / 14 - 3, H / 10 - 3); g.fillStyle = '#1668e3'; g.fillRect(0, H * .9, W, H * .1); });
  pon(L, suaveCaja(8.7, 3.2, .22, .1), '#ffffff', 0, 1.75, -3.75); w.position.set(0, 1.72, -3.63); w.receiveShadow = true; L.add(w);
  pon(L, suaveCaja(4.9, 1, .12, .06), '#ffc21a', -1.3, 2.62, -3.56); const r = rotulo('Lavadero Sepúlveda', 4.6, .56, '#07303a'); r.position.set(-1.3, 2.74, -3.48); L.add(r); const m = rotulo('Lavado a mano', 2.4, .32, '#07303a'); m.position.set(-1.3, 2.34, -3.48); L.add(m);
  for (const y of [1.55, 2.35]) pon(L, caja(1.9, .06, .42), cromo, 2.95, y, -3.4);
  ['#1668e3', '#f0442f', '#22a35a', '#ffc21a', '#7a4be0'].forEach((c, i) => { const x = 2.2 + i * .36; pon(L, new T.CylinderGeometry(.1, .11, .36, 14), c, x, 2.57, -3.4); pon(L, new T.CylinderGeometry(.04, .04, .1, 10), '#ffffff', x, 2.8, -3.4); });
  ['#ffc21a', '#8fd8e8', '#ffffff', '#ffc21a'].forEach((c, i) => pon(L, suaveCaja(.62, .1, .34, .04), c, 2.5 + (i > 1 ? .75 : 0), 1.64 + (i % 2) * .1, -3.4));
}
const cubo = (x, z, c) => { const q = pon(L, new T.CylinderGeometry(.3, .23, .52, 22), c, x, .48, z); const a = pon(L, new T.TorusGeometry(.29, .016, 8, 24, Math.PI), cromo, x, .72, z); a.rotation.x = -1.2; for (let i = 0; i < 12; i++) bola(L, '#ffffff', x + Math.sin(i * 2.4) * .16 * (i % 3) / 1.5, .76 + (i % 4) * .025, z + Math.cos(i * 2.4) * .16 * (i % 3) / 1.5, .09); return q; };
cubo(-3.7, 2.75, '#1668e3'); cubo(-3.1, 3.2, '#f0442f');
// hidrolimpiadora
pon(L, suaveCaja(.72, .74, .56, .12), '#ffc21a', 3.6, .74, -2.25); pon(L, suaveCaja(.56, .2, .5, .06), '#2b3338', 3.6, 1.18, -2.25); for (const s of [-1, 1]) { const r = pon(L, new T.CylinderGeometry(.2, .2, .1, 20), '#20262b', 3.6 + s * .4, .42, -2.4); r.rotation.z = Math.PI / 2; tramo(L, [3.6 + s * .24, 1.1, -2.5], [3.6 + s * .24, 1.75, -2.62], .025, '#2b3338'); } tramo(L, [3.36, 1.75, -2.62], [3.84, 1.75, -2.62], .03, '#2b3338');

/* coche: mira hacia +x. "Car Concept", CC BY 4.0 (ver coche/LICENCIA.txt), aligerado y sin logotipos */
const coche = new T.Group(); coche.position.set(-1.05, .22, -.05); L.add(coche);
const espuma = [], O = new T.Object3D(); let burb = null;
const chorro = new T.InstancedMesh(new T.SphereGeometry(1, 6, 5), new T.MeshBasicMaterial({ color: 0xf4feff, transparent: true, opacity: .75 }), 220); chorro.frustumCulled = false; chorro.visible = false; L.add(chorro);
function ponEspuma() { burb = new T.InstancedMesh(new T.SphereGeometry(1, 9, 7), mat('#fbfeff', { roughness: .5, transparent: true, opacity: .9 }), espuma.length); burb.receiveShadow = true; burb.frustumCulled = false; L.add(burb); }
async function traeCoche() {
  const K = 1.5, lin = c => new T.Color(c).convertSRGBToLinear(), laca = c => new T.MeshPhysicalMaterial({ color: lin(c), envMap: L.userData.env, metalness: .55, roughness: .38, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.05 });
  const M = {
    'Paint 1': laca('#c80f18'), 'Paint 2': laca('#15191c'), Glass: brillo('#0c171b', { roughness: .03, metalness: .2, transparent: true, opacity: .62, envMapIntensity: 1.2 }),
    Plastico: brillo('#14181a', { roughness: .6, metalness: 0 }), Mechanical: brillo('#2a2f32', { roughness: .6, metalness: .5 }), 'Interior 1': brillo('#1d2022', { roughness: .75, metalness: 0 }), 'Interior 2': brillo('#26292b', { roughness: .8, metalness: 0 }), 'Interior 3': brillo('#8f1a1c', { roughness: .6, metalness: 0 }),
    Hardware: brillo('#9aa3a7', { metalness: .9, roughness: .3 }), Dashboard: brillo('#101416', { emissive: lin('#7a3b10') }), Mirror: brillo('#ffffff', { metalness: 1, roughness: .03 }), Brake: brillo('#c8201c'), Disc: brillo('#aeb6b9', { metalness: .9, roughness: .4 }),
    Tireside: brillo('#1b1d1e', { roughness: .7, metalness: 0 }), Tiretread: brillo('#131516', { roughness: .85, metalness: 0 }), Rim1: brillo('#c9d0d3', { metalness: .9, roughness: .24 }), Rim2: brillo('#eef2f3', { metalness: 1, roughness: .12 }),
    Signallight: brillo('#ff8a1f', { emissive: lin('#6b2f00') }), Brakelight: brillo('#e01212', { emissive: lin('#8a0000') }), Headlight: brillo('#f3fbff', { emissive: lin('#b9d8e6') }),
  };
  try {
    const [g, e] = await Promise.all([new T.GLTFLoader().loadAsync('coche/coche.glb'), fetch('coche/espuma.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })]);
    g.scene.traverse(o => { if (!o.isMesh) return; const v = o.material, n = M[v.name]; o.castShadow = v.name !== 'Glass'; o.receiveShadow = true; if (n) { if (v.aoMap) { n.aoMap = v.aoMap; n.aoMapIntensity = .8; } o.material = n; } });
    g.scene.scale.setScalar(K); g.scene.rotation.y = Math.PI / 2; coche.add(g.scene);
    let s = 11; const az = () => (s = s * 16807 % 2147483647) / 2147483647, n = new T.Vector3(), y = new T.Vector3(0, 1, 0), k = K / 1000, q = coche.position;
    for (let i = 0; i < e.length; i += 6) { const w = az(); espuma.push([q.x + e[i + 2] * k, q.y + e[i + 1] * k, q.z - e[i] * k, .05 + w * w * .14, az(), new T.Quaternion().setFromUnitVectors(y, n.set(e[i + 5], e[i + 4], -e[i + 3]).normalize())]); }
  } catch (e) { console.warn('Coche sencillo: no se ha podido cargar el realista', e); espuma.length = 0; cocheSencillo(); }
  ponEspuma(); pedir();
}
function cocheSencillo() {
  const pintura = brillo('#c4161c'), vidrio = brillo('#0e1b20', { roughness: .05, metalness: .5 }), negro = mat('#1a1f22');
  const perfil = (dibuja, ancho, b, m) => { const s = new T.Shape(); dibuja(s); const g = new T.ExtrudeGeometry(s, { depth: ancho - 2 * b, bevelEnabled: true, bevelSize: b * .55, bevelThickness: b, bevelSegments: 5, curveSegments: 20 }); g.translate(0, 0, -(ancho - 2 * b) / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = Math.abs(p.getX(i)); p.setZ(i, p.getZ(i) * (1 - Math.max(0, y - 1.35) * .2 - Math.max(0, x - 2.2) * .09)); } g.computeVertexNormals(); return pon(coche, g, m); };
  const chapa = perfil(s => { s.moveTo(-2.85, .5); s.lineTo(-2.5, .42); s.absarc(-1.85, .5, .6, Math.PI, 0, true); s.lineTo(1.25, .38); s.absarc(1.85, .5, .6, Math.PI, 0, true); s.lineTo(2.8, .44); s.quadraticCurveTo(3, .75, 2.88, 1.02); s.quadraticCurveTo(2.6, 1.3, 1.45, 1.42); s.lineTo(-2.35, 1.5); s.quadraticCurveTo(-2.9, 1.45, -2.92, 1.05); s.closePath(); }, 2.7, .2, pintura);
  const luna = perfil(s => { s.moveTo(1.55, 1.36); s.quadraticCurveTo(1, 1.95, .5, 2.12); s.quadraticCurveTo(-.5, 2.32, -1.6, 2.16); s.quadraticCurveTo(-2.2, 1.95, -2.5, 1.42); s.closePath(); }, 2.34, .14, vidrio);
  const techo = perfil(s => { s.moveTo(.56, 2.1); s.quadraticCurveTo(-.5, 2.34, -1.7, 2.14); s.lineTo(-1.66, 2.2); s.quadraticCurveTo(-.5, 2.4, .5, 2.2); s.closePath(); }, 2.3, .12, pintura);
  for (const s of [-1, 1]) {
    const z = s * 1.17, a = s * 1; // montantes, puertas, retrovisor, tiradores
    tramo(coche, [1.5, 1.42, z], [.55, 2.14, a], .045, pintura); tramo(coche, [-.45, 1.45, s * 1.2], [-.5, 2.24, s * .98], .045, pintura); tramo(coche, [-2.35, 1.48, z], [-1.65, 2.17, a], .08, pintura);
    for (const x of [.95, -.48, -1.5]) pon(coche, caja(.014, .8, .012), negro, x, 1, s * 1.345, false); for (const x of [-.25, -1.3]) pon(coche, suaveCaja(.26, .05, .05, .02), cromo, x, 1.22, s * 1.36);
    pon(coche, caja(2.35, .06, .03), negro, 0, .5, s * 1.33, false); bola(coche, pintura, 1.12, 1.56, s * 1.42, .1, .1, .16);
    bola(coche, brillo('#f4fbff', { roughness: .05 }), 2.72, 1.02, s * .92, .2, .13, .22); bola(coche, brillo('#a30d12', { roughness: .1 }), -2.86, 1.16, s * .95, .09, .17, .2);
  }
  pon(coche, suaveCaja(.08, .22, 1.3, .03), negro, 2.93, .68, 0); pon(coche, suaveCaja(.05, .17, .8, .02), '#ffffff', 2.99, .67, 0); pon(coche, suaveCaja(.05, .17, .8, .02), '#ffffff', -2.98, .85, 0);
  for (const x of [-1.85, 1.85]) for (const s of [-1, 1]) {
    const w = new T.Group(); w.position.set(x, .5, s * 1.17); coche.add(w); const n = pon(w, new T.CylinderGeometry(.5, .5, .32, 36), '#15191b'); n.rotation.x = Math.PI / 2; const f = pon(w, new T.CylinderGeometry(.35, .35, .33, 30), '#3a4347'); f.rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i++) { const r = pon(w, suaveCaja(.09, .34, .05, .02), cromo, Math.sin(i * 1.2566) * .17, Math.cos(i * 1.2566) * .17, s * .17); r.rotation.z = -i * 1.2566; } const o = pon(w, new T.TorusGeometry(.345, .025, 8, 36), cromo, 0, 0, s * .165); o.castShadow = false; bola(w, cromo, 0, 0, s * .18, .07, .07, .03);
    pon(coche, new T.CylinderGeometry(.58, .58, .3, 30), '#0b0e10', x, .52, s * .9, false).rotation.x = Math.PI / 2;
  }
  coche.updateMatrixWorld(true); L.updateMatrixWorld(true); const r = new T.Raycaster(), a = new T.Vector3(), b = new T.Vector3(), piezas = [chapa, luna, techo]; let s = 7; const az = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) {
    const m = i % 5, x = az() * 5.6 - 2.8; if (m < 3) { a.set(x, 4, az() * 2.4 - 1.2); b.set(0, -1, 0); } else { a.set(x, .75 + az() * .9, m === 3 ? 3 : -3); b.set(0, 0, m === 3 ? -1 : 1); }
    r.set(coche.localToWorld(a), b); const h = r.intersectObjects(piezas)[0]; if (h) { const p = L.worldToLocal(h.point.clone()); const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(b) > 0) n.negate(); const g = az(); espuma.push([p.x, p.y, p.z, .05 + g * g * .15, az(), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), n)]); }
  }
}
const operarios = [], boca = new T.Vector3(), blanco = new T.Vector3();
function lavado(t) { // ciclo de 40 s: enjabonar, frotar, aclarar de delante atrás y secar
  const c = t / 40 % 1, aclara = Math.max(0, Math.min(1, (c - .55) / .25)), riega = c > .5 && c < .83;
  if (burb) espuma.forEach(([x, y, z, r, f, gi], i) => { const q = Math.min(1, Math.max(0, (c - f * .22) * 12)) * Math.min(1, Math.max(0, ((1 - aclara) * 7.4 - 4.4 - x + f * .5) * 3)); O.position.set(x, y, z); O.quaternion.copy(gi); O.scale.set(r * q * 1.15, r * q * .42, r * q * 1.15); O.updateMatrix(); burb.setMatrixAt(i, O.matrix); }); if (burb) burb.instanceMatrix.needsUpdate = true;
  for (const o of operarios) {
    const f = t * o.ritmo; o.mueve('Head', Math.sin(f * .5) * .05 + .12, Math.sin(f * .37) * .15, 0); const p = f % 4.2; o.piel.morphTargetInfluences[0] = p < .18 ? 1 : 0;
    if (o.tarea === 'lanza') { const g = riega ? Math.sin(t * 1.3) * .16 : 0; o.mueve('Spine', 0, g, 0); }
    else { o.mueve('Spine', Math.sin(f * .8) * .03, Math.sin(f * .45) * .14, 0); o.mueve('RightArm', Math.sin(f * 2.6) * .1, Math.cos(f * 2.6) * .2, 0); o.mueve('LeftArm', Math.sin(f * .9) * .03, 0, 0); }
  }
  chorro.visible = riega && !!operarios.lanza;
  if (chorro.visible) {
    operarios.lanza.punta.getWorldPosition(boca); L.worldToLocal(boca); operarios.lanza.punta.localToWorld(blanco.set(0, -1.4, 0)); L.worldToLocal(blanco);
    for (let i = 0; i < 220; i++) { const k = (i / 220 + t * 2.4) % 1, d = k * .26; O.position.set(boca.x + (blanco.x - boca.x) * k + Math.sin(i * 7.3) * d, boca.y + (blanco.y - boca.y) * k + Math.sin(i * 3.1) * d - k * k * .15, boca.z + (blanco.z - boca.z) * k + Math.cos(i * 5.7) * d); if (k > .82) O.position.y += (k - .82) * 2.2 * Math.abs(Math.sin(i * 9.1)); O.quaternion.set(0, 0, 0, 1); O.scale.setScalar(.018 + k * .028); O.updateMatrix(); chorro.setMatrixAt(i, O.matrix); } chorro.instanceMatrix.needsUpdate = true;
  }
}

/* ---------- cámara ---------- */
const V = { az: .2, el: .74, zoom: 1, foco: null, mira: new T.Vector3(0, 0, 0), dist: 50 };
let W = 0, H = 0;
function meta() {
  const s = V.foco === 'lavado' ? { x: 0, z: 5 } : V.foco && SECTORES.find(q => q.id === V.foco), t = Math.tan(cam.fov * Math.PI / 360), an = s ? 10.5 : 34, al = s ? 7.4 : 21;
  return { p: new T.Vector3(s ? s.x : 0, s ? .9 : .3, s ? s.z : .2), d: Math.max(an / (2 * t * cam.aspect), al / (2 * t)) * V.zoom + (s ? 3 : 0) };
}
function camara(k) { const m = meta(); V.mira.lerp(m.p, k); V.dist += (m.d - V.dist) * k; const c = Math.cos(V.el); cam.position.set(V.mira.x + Math.sin(V.az) * c * V.dist, V.mira.y + Math.sin(V.el) * V.dist, V.mira.z + Math.cos(V.az) * c * V.dist); cam.lookAt(V.mira); return Math.abs(m.d - V.dist) + V.mira.distanceTo(m.p) > .02; }
const mide = () => { W = stage.clientWidth; H = stage.clientHeight; if (!W || !H) return; R.setPixelRatio(Math.min(devicePixelRatio, 1.75)); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); camara(1); pedir(); };
const ro = new ResizeObserver(mide); ro.observe(stage);

const dedos = new Map(); let mov = 0, pinza = 0;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); if (dedos.size === 1) mov = 0; pinza = 0; });
cv.addEventListener('pointermove', e => {
  const a = dedos.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; dedos.set(e.pointerId, [e.clientX, e.clientY]); mov += Math.abs(dx) + Math.abs(dy);
  if (dedos.size === 2) { const [p, q] = [...dedos.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinza) V.zoom = Math.min(1.5, Math.max(.45, V.zoom * pinza / d)); pinza = d; }
  else { V.az = Math.min(1.05, Math.max(-.75, V.az - dx * .006)); V.el = Math.min(1.25, Math.max(.35, V.el + dy * .005)); }
  pedir();
});
const ray = new T.Raycaster();
const suelta = e => {
  if (!dedos.delete(e.pointerId)) return; pinza = 0; if (e.type !== 'pointerup' || mov > 8 || dedos.size) return;
  const b = cv.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam);
  let o = ray.intersectObjects([...Object.values(salas), L], true)[0]?.object, i = null; for (let q = o; q; q = q.parent) if (q === L) { window.Panel?.todo(); window.Oficina.enfoca('lavado'); return; }
  while (o && !o.userData.s) { if (o.userData.i != null) i = o.userData.i; o = o.parent; }
  if (o) window.Panel?.sector(o.userData.s, V.foco === o.userData.s ? i : null);
};
cv.addEventListener('pointerup', suelta); cv.addEventListener('pointercancel', suelta);
cv.addEventListener('wheel', e => { e.preventDefault(); V.zoom = Math.min(1.5, Math.max(.45, V.zoom * Math.exp(e.deltaY * .001))); pedir(); }, { passive: false });

/* ---------- nombres sobre las personas ---------- */
const et = [0, 1, 2, 3].map(() => { const d = document.createElement('div'); d.className = 'tag'; d.hidden = true; tags.append(d); return d; }), v3 = new T.Vector3();
let activo = null, elegido = null; const robotAlto = (k, i) => gente[k][i].real ? 2.65 : 3.1;
function nombres() {
  const s = SECTORES.find(q => q.id === (V.foco || activo?.s));
  et.forEach((d, i) => {
    const on = !!s && activo?.s === s.id && activo.i === i; if (!s || (!V.foco && !on)) { d.hidden = true; return; }
    const t = s.agentes[i][0] + (on ? ' está trabajando' : ''); if (d.textContent !== t) d.textContent = t;
    d.className = 'tag' + (on || elegido === i ? ' on' : ''); d.hidden = false;
    gente[s.id][i].g.getWorldPosition(v3); v3.y += robotAlto(s.id, i); v3.project(cam);
    const a = d.offsetWidth / 2, x = Math.min(W - a - 4, Math.max(a + 4, (v3.x + 1) / 2 * W));
    d.style.transform = `translate(${x}px,${(1 - v3.y) / 2 * H}px) translate(-50%,-100%)`;
  });
}
window.Oficina = {
  enfoca(id) { V.foco = id || null; V.zoom = 1; elegido = null; over.hidden = !id; this.marca(); if (id) { V.az = .3; V.el = .62; } else { V.az = .2; V.el = .74; } if (quieto) camara(1); pedir(); },
  elige(s, i) { elegido = i; this.marca(); pedir(); },
  trabaja(s, i) { activo = s ? { s, i } : null; for (const k in gente) gente[k].forEach((r, j) => r.trabaja = k === s && j === i); this.marca(); pedir(); },
  marca() { for (const k in gente) gente[k].forEach((r, j) => r.halo.visible = r.trabaja || (k === V.foco && j === elegido)); }
};

function pose(t) {
  for (const k in gente) for (const r of gente[k]) {
    const f = t + r.fase, w = r.trabaja;
    if (r.halo.visible) r.halo.scale.setScalar(w ? 1 + Math.sin(f * 5) * .08 : 1);
    if (r.real) { // persona realista: respira, mira, parpadea y teclea
      r.mueve('Head', w ? .1 + Math.sin(f * 1.7) * .03 : Math.sin(f * .6) * .05, w ? Math.sin(f * .9) * .08 : Math.sin(f * .43) * .3, 0);
      r.mueve('Spine2', Math.sin(f * 1.5) * .012, 0, 0);
      for (const [l, d] of [['Left', 0], ['Right', 2.4]]) { r.mueve(l + 'ForeArm', w ? Math.sin(f * 11 + d) * .035 : 0, w ? Math.sin(f * 2.3 + d) * .05 : 0, 0); r.mueve(l + 'FingerBase', w ? Math.sin(f * 17 + d) * .16 : 0, 0, 0); }
      const c = f % 4.2; r.piel.morphTargetInfluences[0] = c < .18 ? Math.sin(c / .18 * Math.PI) : 0; continue;
    }
    r.cab.rotation.set(w ? .12 + Math.sin(f * 5) * .04 : Math.sin(f * .7) * .04, w ? Math.sin(f * 2) * .12 : Math.sin(f * .45) * .35, 0); r.cab.position.y = 1.42 + Math.sin(f * (w ? 5 : 1.6)) * (w ? .012 : .006);
    r.manos.forEach((m, i) => m.rotation.x = w ? Math.sin(f * 16 + i * 3) * .1 : Math.sin(f + i) * .02);
    const p = f % 4.2 < .13 ? .1 : 1; r.ojos.forEach(o => o.scale.y = p);
  }
  lavado(t);
}
const reloj = new T.Clock(); let t = 0, par = false;
function bucle() {
  requestAnimationFrame(bucle); const dt = Math.min(.05, reloj.getDelta()); if (document.hidden || !W) return;
  const mueve = camara(quieto ? 1 : 1 - Math.exp(-dt * 5));
  if (quieto && !sucio && !mueve) return; sucio = false;
  if (!quieto) t += dt; pose(t); R.shadowMap.autoUpdate = quieto; R.shadowMap.needsUpdate = (par = !par); R.render(E, cam); nombres();
}
const ini = window.Panel?.estado.sector; if (ini) window.Oficina.enfoca(ini);
wait.hidden = true;
// retratos para el panel, hechos con la propia maqueta
const fotosPanel = {};
function retratos(ids) {
  R.shadowMap.autoUpdate = true;
  const c = new T.PerspectiveCamera(20, 1, .1, 60), o = new T.Vector3(); R.setPixelRatio(1); R.setSize(160, 160, false); pose(1);
  for (const id of ids) fotosPanel[id] = gente[id].map(q => {
    if (q.real) { q.mueve('Head', 0, .1, 0); q.piel.morphTargetInfluences[0] = 0; q.g.updateMatrixWorld(true); q.h.Head.getWorldPosition(o); c.position.set(o.x + .4, o.y + .22, o.z + 1.95); c.lookAt(o.x, o.y + .1, o.z); }
    else { q.cab.rotation.set(0, .12, 0); q.ojos.forEach(e => e.scale.y = 1); q.cab.getWorldPosition(o); c.position.set(o.x + .55, o.y + .55, o.z + 3); c.lookAt(o.x, o.y + .3, o.z); }
    R.render(E, c); return cv.toDataURL('image/png');
  });
  window.Panel?.retratos({ ...fotosPanel }); mide(); if (W) R.render(E, cam);
}
retratos(SECTORES.map(s => s.id));

/* ---------- personas realistas: sustituyen a los muñecos según se cargan ---------- */
// Avatares de la biblioteca VALID (licencia MIT, ver personas/LICENCIA.txt), aligerados.
const MODELOS = {
  facturas: ['Hispanic_F_1_Busi', 'White_M_1_Busi', 'White_F_2_Busi', 'MENA_M_1_Busi'],
  correo: ['MENA_F_1_Busi', 'Hispanic_M_1_Busi', 'Hispanic_F_2_Busi', 'Hispanic_M_3_Busi'],
  marketing: ['Black_F_1_Casual', 'White_M_2_Casual', 'Hispanic_F_3_Casual', 'MENA_M_2_Casual'],
  publicidad: ['White_F_1_Casual', 'Hispanic_M_2_Casual', 'MENA_F_2_Casual', 'Black_M_1_Casual'],
  redes: ['White_F_3_Casual', 'White_M_3_Casual', 'Asian_F_1_Casual', 'Asian_M_1_Casual']
};
const ESC = 1.75, q1 = new T.Quaternion(), q2 = new T.Quaternion(), p1 = new T.Vector3(), p2 = new T.Vector3(), eu = new T.Euler();
function prepara(raiz) {
  const h = {}; let piel = null;
  raiz.traverse(o => {
    if (o.isBone) h[o.name] = o;
    if (!o.isMesh) return;
    o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.raycast = () => {}; if (o.morphTargetInfluences?.length) piel = o;
    const m = o.material; m.roughness = .78; if (m.name === 'pelo') m.alphaTest = .45;
    if (m.map && !m.map.isCanvasTexture) { // textura a 1024 para no agotar la memoria del móvil
      const c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').drawImage(m.map.image, 0, 0, 1024, 1024);
      const n = new T.CanvasTexture(c); n.flipY = false; n.encoding = T.sRGBEncoding; n.anisotropy = 4; n.wrapS = m.map.wrapS; n.wrapT = m.map.wrapT; m.map.dispose(); m.map = n;
    }
  });
  if (!piel || !h.Hips) throw new Error('modelo incompleto');
  raiz.updateMatrixWorld(true);
  const aplica = (b, giro) => { b.parent.getWorldQuaternion(q2); b.quaternion.premultiply(q2).premultiply(giro).premultiply(q2.invert()); b.updateMatrixWorld(true); };
  const apunta = (b, hijo, x, y, z) => { h[b].getWorldPosition(p1); h[hijo].getWorldPosition(p2); aplica(h[b], q1.setFromUnitVectors(p2.sub(p1).normalize(), new T.Vector3(x, y, z).normalize())); };
  const gira = (b, x, y, z, a) => aplica(h[b], q1.setFromAxisAngle(new T.Vector3(x, y, z).normalize(), a));
  const animable = nombres => { const base = {}; for (const n of nombres) { const pw = h[n].parent.getWorldQuaternion(new T.Quaternion()); base[n] = [h[n], h[n].quaternion.clone(), pw, pw.clone().invert()]; } return (n, x, y, z) => { const [b, q0, pw, pi] = base[n]; b.quaternion.copy(pi).multiply(q1.setFromEuler(eu.set(x, y, z))).multiply(pw).multiply(q0); }; };
  return { h, piel, apunta, gira, animable };
}
function sienta(q, raiz) {
  const { h, piel, apunta, gira, animable } = prepara(raiz);
  gira('Spine', 1, 0, 0, .06);
  for (const [l, s] of [['Left', 1], ['Right', -1]]) {
    apunta(l + 'UpLeg', l + 'Leg', s * .14, -.04, 1); apunta(l + 'Leg', l + 'Foot', 0, -1, .06); apunta(l + 'Foot', l + 'ToeBase', s * .15, -.45, 1);
    apunta(l + 'Arm', l + 'ForeArm', s * .3, -1, .38); apunta(l + 'ForeArm', l + 'Hand', -s * .42, .1, 1);
    gira(l + 'ForeArm', -s * .42, .1, 1, s * .6); apunta(l + 'Hand', l + 'HandMiddle1', -s * .15, -.12, 1); gira(l + 'Hand', -s * .15, -.12, 1, s * .85);
    for (const d of ['Index', 'Middle', 'Ring', 'Pinky']) for (const n of [1, 2, 3]) gira(l + 'Hand' + d + n, 1, 0, 0, .24);
  }
  h.Hips.getWorldPosition(p1); h.LeftFoot.getWorldPosition(p2);
  const g = q.g, k = ESC / g.scale.x, alto = p1.y - p2.y + .09; // cadera sobre el suelo, en metros
  const grupo = new T.Group(); grupo.scale.setScalar(k); raiz.position.set(raiz.position.x - p1.x, raiz.position.y + alto - p1.y, raiz.position.z - p1.z + .16); grupo.add(raiz);
  for (const o of [...g.children]) if (o !== q.halo) g.remove(o);
  const as = alto - .13; // silla de oficina a su medida
  pon(grupo, suaveCaja(.5, .08, .48, .035), '#20262b', 0, as, .16); pon(grupo, suaveCaja(.46, .52, .06, .03), '#20262b', 0, as + .42, -.1).rotation.x = -.06; pon(grupo, caja(.06, .3, .04), '#20262b', 0, as + .12, -.11);
  pon(grupo, new T.CylinderGeometry(.03, .03, as - .06, 10), '#8aa7ae', 0, as / 2, .14); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, b = pon(grupo, caja(.04, .03, .28), '#8aa7ae', Math.sin(a) * .13, .05, .14 + Math.cos(a) * .13); b.rotation.y = a; }
  g.add(grupo); const toque = new T.Mesh(caja(1, 1.9, 1.1), mat('#ffffff')); toque.position.set(0, .85, .2); toque.visible = false; g.add(toque);
  g.updateMatrixWorld(true);
  Object.assign(q, { h, piel, real: true, mueve: animable(['Head', 'Spine2', 'LeftForeArm', 'RightForeArm', 'LeftFingerBase', 'RightFingerBase']) });
  q.halo.scale.setScalar(1);
}
// Operarios de pie: gorra, delantal impermeable y su herramienta. En metros, mirando a +z, y luego se colocan.
function operario(raiz, tarea, x, z, giro) {
  const { h, piel, apunta, gira, animable } = prepara(raiz), lanza = tarea === 'lanza', techo = tarea === 'esponja', gr = new T.Group();
  for (const [l, s] of [['Left', 1], ['Right', -1]]) { apunta(l + 'UpLeg', l + 'Leg', s * .16, -1, s * .12); apunta(l + 'Leg', l + 'Foot', s * .06, -1, -.08); apunta(l + 'Foot', l + 'ToeBase', s * .3, -.5, 1); }
  gira('Spine', 1, 0, 0, lanza ? .1 : techo ? .42 : .24);
  for (const [l, s] of [['Left', 1], ['Right', -1]]) {
    const izq = s > 0; if (lanza) { apunta(l + 'Arm', l + 'ForeArm', s * .28, -1, izq ? .75 : .05); apunta(l + 'ForeArm', l + 'Hand', -s * (izq ? .75 : .3), izq ? 0 : .02, 1); }
    else { apunta(l + 'Arm', l + 'ForeArm', s * .3, techo ? -.95 : -.85, 1); apunta(l + 'ForeArm', l + 'Hand', -s * .15, techo ? -.42 : -.25, 1); }
    gira(l + 'ForeArm', 0, 0, 1, s * (lanza ? .2 : .7)); apunta(l + 'Hand', l + 'HandMiddle1', -s * .1, -.12, 1); if (!lanza) gira(l + 'Hand', 0, 0, 1, s * .8);
    for (const d of ['Index', 'Middle', 'Ring', 'Pinky']) for (const n of [1, 2, 3]) gira(l + 'Hand' + d + n, lanza ? 0 : 1, lanza ? -s : 0, 0, lanza ? .9 : .15);
  }
  h.LeftFoot.getWorldPosition(p1); h.RightFoot.getWorldPosition(p2); raiz.position.y += .1 - Math.min(p1.y, p2.y); gr.add(raiz); gr.updateMatrixWorld(true);
  const en = (hueso, f) => { const k = new T.Group(); f(k); gr.add(k); k.updateMatrixWorld(true); h[hueso].attach(k); return k; }, pos = n => h[n].getWorldPosition(new T.Vector3());
  const c = pos('Head'); en('Head', k => { k.position.copy(c); k.rotation.x = .08; const g = pon(k, new T.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, 1.55), '#1668e3', 0, .105, .02); g.scale.set(.104, .125, .125); const v = pon(k, new T.CylinderGeometry(.085, .085, .01, 24), '#0f4fb0', 0, .118, .115); v.scale.z = 1.05; v.rotation.x = .16; });
  const e = pos('Spine1'); en('Spine', k => { k.position.copy(e); k.rotation.x = .12; const a = new T.MeshStandardMaterial({ color: new T.Color('#1668e3').convertSRGBToLinear(), side: T.DoubleSide, roughness: .4 }); const f = pon(k, new T.CylinderGeometry(.175, .235, .78, 24, 1, true, -1.35, 2.7), a, 0, -.14, .015); f.scale.z = .84; const ci = pon(k, new T.TorusGeometry(.19, .012, 8, 30, Math.PI), '#0f4fb0', 0, -.02, .01); ci.rotation.x = Math.PI / 2; ci.scale.y = .86; });
  const d = pos('RightHandMiddle1'), i = pos('LeftHandMiddle1'); let punta = null;
  if (lanza) en('RightHand', k => { // la lanza pasa por las dos manos
    const v = i.clone().sub(d); v.y = -.14; v.normalize(); giro = Math.atan2(1.6 - x, .4 - z) - Math.atan2(v.x, v.z); // apunta al capó
    const fin = d.clone().addScaledVector(v, .7), a = d.clone().addScaledVector(v, -.12); tramo(k, a.toArray(), d.clone().addScaledVector(v, .5).toArray(), .02, '#20262b'); tramo(k, d.toArray(), fin.toArray(), .009, cromo); tramo(k, fin.toArray(), fin.clone().addScaledVector(v, .07).toArray(), .016, '#ffc21a'); tramo(k, a.toArray(), a.clone().add(new T.Vector3(0, -.13, -.02)).toArray(), .018, '#20262b');
    punta = new T.Object3D(); punta.position.copy(fin).addScaledVector(v, .07); punta.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), v); k.add(punta);
  });
  else { en('RightHand', k => { if (techo) { pon(k, suaveCaja(.17, .06, .11, .025), '#ffc21a', d.x, d.y - .035, d.z + .03); for (let n = 0; n < 7; n++) bola(k, '#ffffff', d.x + Math.sin(n * 2.4) * .08, d.y - .05, d.z + .03 + Math.cos(n * 2.4) * .06, .022); } else pon(k, suaveCaja(.24, .03, .2, .012), '#ffc21a', d.x, d.y - .03, d.z + .03); }); }
  const mueve = animable(['Head', 'Spine', 'RightArm', 'LeftArm']);
  gr.scale.setScalar(ESC); gr.position.set(x, .22, z); gr.rotation.y = giro; L.add(gr);
  const o = { tarea, piel, mueve, punta, ritmo: .9 + operarios.length * .13 }; operarios.push(o); if (lanza) { operarios.lanza = o; gr.updateMatrixWorld(true); // manguera hasta la máquina
    const m = L.worldToLocal(gr.localToWorld(d.clone().add(new T.Vector3(0, -.13, -.1)))); const cu = new T.CatmullRomCurve3([m, new T.Vector3(m.x + .25, .9, m.z - .1), new T.Vector3(3.95, .27, m.z - .7), new T.Vector3(3.2, .27, -1.1), new T.Vector3(3.55, .3, -1.6), new T.Vector3(3.6, .6, -1.95)]); pon(L, new T.TubeGeometry(new T.CatmullRomCurve3(cu.getPoints(60).map(p => { p.y = Math.max(p.y, .262); return p; })), 120, .035, 8), '#20262b'); }
}
async function llegan() {
  await traeCoche();
  if (!T.GLTFLoader) return;
  const c = new T.GLTFLoader(); c.register(p => { p.textureLoader = new T.TextureLoader(p.options.manager); return { name: 'imagenes' }; });
  const cola = SECTORES.flatMap(s => MODELOS[s.id].map((m, i) => [s.id, i, m])), quedan = {}; let n = 0, mal = 0; SECTORES.forEach(s => quedan[s.id] = 4);
  wait.hidden = false; const di = () => wait.textContent = `Llega el equipo: ${n} de 20`; di();
  const uno = async () => {
    for (let x; x = cola.shift();) {
      const [id, i, m] = x;
      try { const g = await c.loadAsync(`personas/${m}.glb`); sienta(gente[id][i], g.scene); } catch (e) { mal++; console.warn('No se pudo cargar', m, e); }
      n++; di(); pedir(); if (!--quedan[id]) retratos([id]); await new Promise(r => setTimeout(r, 30));
    }
  };
  await Promise.all([uno(), uno(), uno()]); wait.hidden = true;
  for (const [m, ...d] of [['MENA_M_3_Util', 'lanza', 3.6, 2.5, -1.75], ['Asian_M_3_Util', 'esponja', -1.2, -2.1, 0], ['Black_F_3_Util', 'bayeta', -1.7, 2.55, Math.PI - .25]])
    try { operario((await c.loadAsync(`personas/${m}.glb`)).scene, ...d); pedir(); } catch (e) { console.warn('Falta un operario', m, e); }
}
setTimeout(llegan, 400);
bucle();
}
}
