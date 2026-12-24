// Copia el manganeso en San Enrique desde el Reporte Mapocho a contenido/siss.json: npm run siss
// Se corre a mano: gob.cl no acepta consultas automáticas desde servidores.
import { writeFile } from 'node:fs/promises';
import { leerReporte, REPORTE } from '../lib/rio.js';
const r = await fetch(REPORTE);
if (!r.ok) throw new Error(`gob.cl respondió ${r.status}`);
const dato = leerReporte(await r.text());
await writeFile('contenido/siss.json', `${JSON.stringify(dato, null, 2)}\n`);
console.log(dato);
