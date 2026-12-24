// Límites de las 52 comunas de la Región Metropolitana, para el mapa del río: npm run comunas
// Fuente: División Política Administrativa 2023 (Grupo de Trabajo DPA, SNIT), publicada por la SMA.
import { writeFile } from 'node:fs/promises';

const LIMITES = 'https://ideserver.sma.gob.cl/arcgis/rest/services/IDE/Limites/MapServer/2/query';
const pregunta = { where: "REGION='Metropolitana de Santiago'", outFields: 'COMUNA', outSR: 4326, maxAllowableOffset: .0004, geometryPrecision: 4, f: 'json' };
const r = await fetch(`${LIMITES}?${new URLSearchParams(pregunta)}`, { signal: AbortSignal.timeout(60000) });
const d = await r.json();
if (d.features?.length !== 52) throw new Error(`Se esperaban 52 comunas: ${JSON.stringify(d.error ?? d.features?.length)}`);
const comunas = d.features
  .map((f) => ({ nombre: f.attributes.COMUNA, borde: f.geometry.rings.map((a) => a.map(([x, y]) => [+y.toFixed(4), +x.toFixed(4)])) }))
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
await writeFile('contenido/comunas.json', `[\n${comunas.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`);
console.log(`Listo: ${comunas.length} comunas.`);
