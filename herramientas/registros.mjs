// Cuenta los animales y plantas registrados junto al río antes del derrame: npm run registros
// Fuente: GBIF, la red mundial de datos abiertos de biodiversidad (reúne eBird, iNaturalist y colecciones científicas).
import { readFile, writeFile } from 'node:fs/promises';

const API = 'https://api.gbif.org/v1';
const DESDE = '2015-01-01', HASTA = '2026-11-24'; // el derrame fue el 25 de noviembre de 2026
const KM = 1; // distancia máxima al río; también la imprecisión máxima de la ubicación
const json = async (n) => JSON.parse(await readFile(`contenido/${n}.json`, 'utf8'));
const [mapa, tramos, especies] = await Promise.all(['mapa', 'tramos', 'fauna'].map(json));

async function pedir(ruta, q) {
  for (let i = 0; ; i++) {
    const r = await fetch(`${API}/${ruta}?${new URLSearchParams(q)}`, { signal: AbortSignal.timeout(40000) }).catch((e) => e);
    if (r.ok) return r.json();
    if (i === 3) throw new Error(`GBIF no respondió: ${r.status ?? r.message}`);
    await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
  }
}

// El río en kilómetros, y a qué distancia queda un punto.
const X = 111.32 * Math.cos((33.45 * Math.PI) / 180), Y = 111.32;
const aKm = (lat, lon) => [lon * X, lat * Y];
const deMapa = ([x, y]) => aKm(mapa.norte - (y / mapa.alto) * (mapa.norte - mapa.sur), mapa.oeste + (x / mapa.ancho) * (mapa.este - mapa.oeste));
const rio = [...mapa.sanFrancisco.slice(1).split('L').map((p) => p.split(' ').map(Number)), ...mapa.mapocho].map(deMapa);
const vistos = new Map();
function alRio(lat, lon) {
  const k = `${lat},${lon}`;
  if (vistos.has(k)) return vistos.get(k);
  const [px, py] = aKm(lat, lon);
  let mejor = { d: Infinity, i: 0 };
  for (let i = 0; i < rio.length - 1; i++) {
    const [ax, ay] = rio[i], dx = rio[i + 1][0] - ax, dy = rio[i + 1][1] - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(ax + t * dx - px, ay + t * dy - py);
    if (d < mejor.d) mejor = { d, i: i + t };
  }
  vistos.set(k, mejor);
  return mejor;
}
const puestos = tramos.filter((t) => !t.fueraDelRio).map((t) => ({ nombre: t.nombre, i: alRio(t.lat, t.lon).i }));

const cuenta = {}, fuentes = {}, yaContados = new Set();
const claves = {};
await Promise.all(especies.map(async (e) => {
  const m = await pedir('species/match', { name: e.cientifico, strict: true });
  if (!m.usageKey) throw new Error(`GBIF no conoce ${e.cientifico}`);
  claves[m.acceptedUsageKey ?? m.usageKey] = e.nombre;
}));
function contar(o) {
  if (yaContados.has(o.key) || o.coordinateUncertaintyInMeters > KM * 1000) return;
  yaContados.add(o.key);
  const especie = claves[o.speciesKey] ?? claves[o.acceptedTaxonKey] ?? claves[o.taxonKey];
  const { d, i } = alRio(o.decimalLatitude, o.decimalLongitude);
  if (d > KM || !especie) return;
  const dia = o.eventDate.split('/').pop().slice(0, 10);
  const { nombre } = puestos.reduce((a, b) => (Math.abs(b.i - i) < Math.abs(a.i - i) ? b : a));
  const c = ((cuenta[nombre] ??= {})[especie] ??= { veces: 0, ultima: '' });
  c.veces++;
  if (dia > c.ultima) c.ultima = dia;
  fuentes[o.datasetKey] = (fuentes[o.datasetKey] ?? 0) + 1;
}
// Se pregunta por cajas chicas pegadas al río, para no bajar toda la cuenca.
const cajas = [];
let caja = null, ultimo;
for (const [x, y] of rio) {
  if (caja && Math.max(caja[2], x) - Math.min(caja[0], x) < 4 && Math.max(caja[3], y) - Math.min(caja[1], y) < 4) {
    caja[0] = Math.min(caja[0], x); caja[1] = Math.min(caja[1], y); caja[2] = Math.max(caja[2], x); caja[3] = Math.max(caja[3], y);
  } else cajas.push(caja = caja ? [Math.min(x, ultimo[0]), Math.min(y, ultimo[1]), Math.max(x, ultimo[0]), Math.max(y, ultimo[1])] : [x, y, x, y]);
  ultimo = [x, y];
}
const pagina = (c, offset) => pedir('occurrence/search', [
  ...Object.keys(claves).map((k) => ['taxonKey', k]),
  ['decimalLatitude', `${((c[1] - KM) / Y).toFixed(5)},${((c[3] + KM) / Y).toFixed(5)}`], ['decimalLongitude', `${((c[0] - KM) / X).toFixed(5)},${((c[2] + KM) / X).toFixed(5)}`],
  ['hasGeospatialIssue', false], ['occurrenceStatus', 'PRESENT'], ['eventDate', `${DESDE},${HASTA}`], ['limit', 300], ['offset', offset],
]);
const cola = cajas.map((c) => [c, 0]);
let ocupados = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (cola.length || ocupados) {
    if (!cola.length) { await new Promise((s) => setTimeout(s, 100)); continue; }
    const [c, offset] = cola.shift();
    ocupados++;
    const r = await pagina(c, offset);
    if (!offset) for (let o = 300; o < r.count; o += 300) cola.push([c, o]);
    r.results.forEach(contar);
    ocupados--;
  }
}));

const origen = [];
for (const [k, registros] of Object.entries(fuentes).sort((a, b) => b[1] - a[1])) {
  const d = await pedir(`dataset/${k}`, {});
  origen.push({ nombre: d.title, url: `https://doi.org/${d.doi}`, licencia: d.license, registros });
}
const orden = Object.fromEntries(tramos.filter((t) => cuenta[t.nombre]).map((t) => [t.nombre, Object.fromEntries(Object.entries(cuenta[t.nombre]).sort((a, b) => b[1].veces - a[1].veces))]));
await writeFile('contenido/registros.json', `${JSON.stringify({ desde: DESDE, hasta: HASTA, origen, tramos: orden }, null, 1)}\n`);
for (const [t, x] of Object.entries(orden)) console.log(`${t}: ${Object.entries(x).map(([n, c]) => `${n} ${c.veces} (${c.ultima.slice(0, 7)})`).join(', ')}`);
console.log(origen);
