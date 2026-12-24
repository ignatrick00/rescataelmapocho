// Trazado del Maipo hasta el mar y de los canales que nacen del Mapocho: npm run trazados
// Fuentes: OpenStreetMap (ODbL) y la Red de canales 2020 de la Comisión Nacional de Riego, publicada por la SMA.
import { readFile, writeFile } from 'node:fs/promises';

const CNR = 'https://ideserver.sma.gob.cl/arcgis/rest/services/IDE/Recursos_hidricos_glaciares/MapServer/3';
const mapa = JSON.parse(await readFile('contenido/mapa.json', 'utf8'));
const fin = (([x, y]) => [mapa.norte - (y / mapa.alto) * (mapa.norte - mapa.sur), mapa.oeste + (x / mapa.ancho) * (mapa.este - mapa.oeste)])(mapa.mapocho.at(-1));
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.3, (a[1] - b[1]) * 92.8);
const corto = ([a, b]) => [+a.toFixed(5), +b.toFixed(5)];
// Quita los puntos que casi no cambian el dibujo (Douglas-Peucker).
function simplificar(p, tol) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)], largo = km(a, b) || 1e-9;
  let peor = 0, d = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const x = km(a, b) < 1e-6 ? km(a, p[i]) : Math.abs((b[1] - a[1]) * (a[0] - p[i][0]) - (a[1] - p[i][1]) * (b[0] - a[0])) * 111.3 * 92.8 / largo;
    if (x > d) { d = x; peor = i; }
  }
  return d < tol ? [a, b] : [...simplificar(p.slice(0, peor + 1), tol).slice(0, -1), ...simplificar(p.slice(peor), tol)];
}
async function osm() {
  const q = '[out:json][timeout:20];way["waterway"="river"]["name"~"Maipo|Mapocho"](-33.82,-71.70,-33.58,-70.85);out geom;';
  for (const h of ['overpass-api.de', 'overpass.private.coffee', 'overpass.kumi.systems']) {
    const r = await fetch(`https://${h}/api/interpreter`, { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'mapa-build/1.0' }, signal: AbortSignal.timeout(25000) }).catch(() => null);
    if (r?.ok) return (await r.json()).elements;
  }
  throw new Error('OpenStreetMap no respondió');
}
// El río se divide en brazos: se sigue el camino más corto aguas abajo, desde donde termina nuestro Mapocho hasta el mar.
const vecinos = new Map(), donde = new Map();
for (const { geometry } of await osm()) geometry.forEach((g, i) => {
  const k = `${g.lat},${g.lon}`;
  donde.set(k, [g.lat, g.lon]);
  if (i) { const antes = `${geometry[i - 1].lat},${geometry[i - 1].lon}`; if (!vecinos.has(antes)) vecinos.set(antes, []); vecinos.get(antes).push(k); }
});
const nodos = [...donde.keys()];
const inicio = nodos.reduce((m, k) => (km(donde.get(k), fin) < km(donde.get(m), fin) ? k : m));
const mar = nodos.reduce((m, k) => (donde.get(k)[1] < donde.get(m)[1] ? k : m));
const dist = new Map([[inicio, 0]]), previo = new Map(), porVer = new Set([inicio]);
while (porVer.size) {
  const k = [...porVer].reduce((m, x) => (dist.get(x) < dist.get(m) ? x : m));
  porVer.delete(k);
  if (k === mar) break;
  for (const v of vecinos.get(k) ?? []) {
    const d = dist.get(k) + km(donde.get(k), donde.get(v));
    if (d < (dist.get(v) ?? Infinity)) { dist.set(v, d); previo.set(v, k); porVer.add(v); }
  }
}
if (!dist.has(mar)) throw new Error('El trazado no llega al mar');
const maipo = [];
for (let k = mar; k; k = previo.get(k)) maipo.unshift(donde.get(k));

const q = new URLSearchParams({ where: "LOWER(FUENTEHID) LIKE '%mapocho%'", outFields: 'NOMCAN', returnGeometry: 'true', outSR: '4326', geometryPrecision: '5', maxAllowableOffset: '0.0003', f: 'json' });
const { features } = await (await fetch(`${CNR}/query?${q}`, { signal: AbortSignal.timeout(40000) })).json();
if (!features?.length) throw new Error('La red de canales vino vacía');
const canales = features.map(({ attributes, geometry }) => ({ nombre: attributes.NOMCAN.trim(), trazo: geometry.paths.map((p) => p.map(([lon, lat]) => corto([lat, lon]))) }));
canales.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

const datos = { fuentes: { maipo: 'OpenStreetMap (ODbL)', canales: `Comisión Nacional de Riego, Red de canales 2020: ${CNR}` }, maipo: simplificar([fin, ...maipo], 0.03).map(corto) };
await writeFile('contenido/trazados.json', `${JSON.stringify(datos, null, 1).slice(0, -2).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1,$2]')},\n "canales": [\n${canales.map((c) => `  ${JSON.stringify(c)}`).join(',\n')}\n ]\n}\n`);
console.log(`Empalme a ${km(fin, maipo[0]).toFixed(2)} km. Hasta el mar: ${dist.get(mar).toFixed(0)} km, ${datos.maipo.length} puntos. Canales: ${canales.length}.`);
