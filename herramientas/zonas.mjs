// Límites de regiones, provincias y comunas de donde vienen las frutas y verduras: npm run zonas
// Fuente: División Política Administrativa 2023 (Grupo de Trabajo DPA, SNIT), publicada por la SMA.
import { writeFile } from 'node:fs/promises';
import { REGIONES, RM } from '../lib/frutas.js';

const LIMITES = 'https://ideserver.sma.gob.cl/arcgis/rest/services/IDE/Limites/MapServer';
const OFICIAL = { 'Metropolitana de Santiago': RM, "Libertador General Bernardo O'Higgins": "O'Higgins" };
async function capa(n, campos, donde, tolerancia) {
  const r = await fetch(`${LIMITES}/${n}/query?${new URLSearchParams({ where: donde, outFields: campos, outSR: 4326, maxAllowableOffset: tolerancia, geometryPrecision: 3, f: 'json' })}`, { signal: AbortSignal.timeout(60000) });
  const d = await r.json();
  if (!d.features?.length) throw new Error(`La SMA no entregó los límites: ${JSON.stringify(d.error ?? d).slice(0, 200)}`);
  return d.features;
}
const area = (a) => Math.abs(a.reduce((s, [x, y], i) => { const [u, v] = a[(i + 1) % a.length]; return s + x * v - u * y; }, 0) / 2);
// Se queda con tierra firme e islas grandes, sin Rapa Nui, y en [latitud, longitud].
function contorno(f) {
  const anillos = f.geometry.rings.filter((a) => a[0][0] > -76).sort((a, b) => area(b) - area(a));
  return anillos.filter((a, i) => !i || area(a) > .02).map((a) => a.map(([x, y]) => [+y.toFixed(3), +x.toFixed(3)]));
}
const zonas = {};
const nombre = (r) => OFICIAL[r] ?? r;
for (const f of await capa(0, 'REGION', '1=1', .012)) if (REGIONES[nombre(f.attributes.REGION)] || f.attributes.REGION === 'Antofagasta') zonas[nombre(f.attributes.REGION)] = contorno(f);
for (const f of await capa(1, 'REGION,PROVINCIA', '1=1', .008)) {
  const { REGION: r, PROVINCIA: p } = f.attributes;
  if (REGIONES[nombre(r)]?.some((x) => x.startsWith('Provincia') && x.replace(/^Provincia (de |del )/, '').replace('Elquí', 'Elqui') === p)) zonas[`${nombre(r)}/${p}`] = contorno(f);
}
const comunas = Object.values(REGIONES).flat().filter((x) => !x.startsWith('Provincia') && !x.startsWith('Región'));
for (const f of await capa(2, 'REGION,COMUNA', `COMUNA IN (${[...comunas, 'Llaillay'].map((c) => `'${c}'`).join(',')})`, .005)) {
  const { REGION: r, COMUNA: c } = f.attributes, n = c === 'Llaillay' ? 'Llay Llay' : c;
  if (REGIONES[nombre(r)]?.includes(n)) zonas[`${nombre(r)}/${n}`] = contorno(f);
}
for (const r of Object.keys(REGIONES)) if (!zonas[r]) throw new Error(`Falta la región ${r}`);
console.log('Sin límite propio, se pinta la región:', Object.entries(REGIONES).flatMap(([r, l]) => l.filter((x) => !x.startsWith('Región')).map((x) => `${r}/${x.replace(/^Provincia (de |del )/, '').replace('Elquí', 'Elqui')}`)).filter((k) => !zonas[k]).join(', ') || 'ninguno');
await writeFile('contenido/zonas.json', `{\n${Object.entries(zonas).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}\n`);
console.log(`Listo: ${Object.keys(zonas).length} zonas.`);
