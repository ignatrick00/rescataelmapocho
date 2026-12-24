// Origen de frutas y verduras al día: la copia guardada más los boletines de ODEPA que hayan salido después.
import { readFile } from 'node:fs/promises';
import { alDia } from '../lib/frutas.js';

const base = JSON.parse(await readFile(new URL('../contenido/frutas.json', import.meta.url), 'utf8'));
export default async function handler(req, res) {
  const { datos, fallas } = await alDia(base);
  if (fallas.length) console.error(fallas.join('\n'));
  res.setHeader('Cache-Control', `public, s-maxage=${fallas.length ? 300 : 3600}, stale-while-revalidate=86400`);
  res.status(200).json(datos);
}
