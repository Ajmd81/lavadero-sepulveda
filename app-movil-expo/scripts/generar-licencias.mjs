#!/usr/bin/env node
/**
 * Genera src/licencias/licencias.json: las dependencias que van con la app (las de "dependencies"
 * de package.json y las suyas, sin las de desarrollo), con su licencia y sus líneas de copyright,
 * y el texto completo de cada licencia una sola vez.
 *
 * Uso: npm run licencias (después de cambiar dependencias, con node_modules instalado).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const lock = JSON.parse(readFileSync(join(raiz, 'package-lock.json'), 'utf8'));
const pkg = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8'));
const entradas = lock.packages;

/** Resuelve una dependencia como Node: node_modules del paquete y luego los de sus carpetas padre. */
function resolver(desde, nombre) {
  let base = desde;
  for (;;) {
    const ruta = (base ? `${base}/` : '') + `node_modules/${nombre}`;
    if (entradas[ruta]) return ruta;
    if (!base) return null;
    const i = base.lastIndexOf('/node_modules/');
    base = i === -1 ? '' : base.slice(0, i);
  }
}

// Recorrido desde las dependencias de la app (las de desarrollo no se incluyen en el APK).
const visitadas = new Set();
const pendientes = Object.keys(pkg.dependencies ?? {}).map((n) => resolver('', n)).filter(Boolean);
while (pendientes.length > 0) {
  const ruta = pendientes.pop();
  if (visitadas.has(ruta)) continue;
  visitadas.add(ruta);
  const e = entradas[ruta];
  for (const n of Object.keys({ ...e.dependencies, ...e.optionalDependencies })) {
    const r = resolver(ruta, n);
    if (r && !visitadas.has(r)) pendientes.push(r);
  }
}

const ES_COPYRIGHT = /^\s*(copyright\b|\(c\)|©)/i;
const normalizar = (t) => t.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

function archivoLicencia(ruta) {
  const dir = join(raiz, ruta);
  if (!existsSync(dir)) return null;
  const f = readdirSync(dir).find((x) => /^(licen[cs]e|copying)(\.|-|$)/i.test(x));
  return f ? normalizar(readFileSync(join(dir, f), 'utf8')) : null;
}

const paquetes = new Map();
/** Para cada licencia, cuántas veces aparece cada texto (sin las líneas de copyright). */
const candidatos = new Map();

for (const ruta of visitadas) {
  const e = entradas[ruta];
  const nombre = e.name ?? ruta.slice(ruta.lastIndexOf('node_modules/') + 'node_modules/'.length);
  const licencia = typeof e.license === 'string' ? e.license : 'Sin indicar';
  const clave = `${nombre}@${e.version}`;
  if (paquetes.has(clave)) continue;

  const texto = archivoLicencia(ruta);
  const copyright = texto
    ? [...new Set(texto.split('\n').filter((l) => ES_COPYRIGHT.test(l)).map((l) => l.trim()))].slice(0, 3)
    : [];
  paquetes.set(clave, { nombre, version: e.version, licencia, copyright });

  if (texto && /^[\w.-]+$/.test(licencia)) {
    const sinCopyright = normalizar(texto.split('\n').filter((l) => !ES_COPYRIGHT.test(l)).join('\n'));
    const veces = candidatos.get(licencia) ?? new Map();
    veces.set(sinCopyright, (veces.get(sinCopyright) ?? 0) + 1);
    candidatos.set(licencia, veces);
  }
}

// El texto más repetido de cada licencia es el estándar; los raros suelen ser avisos sueltos.
const textos = {};
for (const [licencia, veces] of [...candidatos].sort(([a], [b]) => a.localeCompare(b))) {
  textos[licencia] = [...veces].sort((a, b) => b[1] - a[1])[0][0];
}

const lista = [...paquetes.values()].sort(
  (a, b) => a.nombre.localeCompare(b.nombre) || a.version.localeCompare(b.version),
);
const salida = join(raiz, 'src/licencias/licencias.json');
mkdirSync(dirname(salida), { recursive: true });
writeFileSync(salida, JSON.stringify({ paquetes: lista, textos }, null, 0) + '\n');
console.log(`${lista.length} paquetes, ${Object.keys(textos).length} textos de licencia → ${salida}`);
