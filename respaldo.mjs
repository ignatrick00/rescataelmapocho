// Actualiza la copia que se muestra si una fuente en vivo no responde: npm run respaldo
import { writeFile } from 'node:fs/promises';
import { obtener } from './lib/rio.js';
const d = await obtener();
if (!Object.values(d).every(Boolean)) throw new Error('Falló una fuente; no se actualiza el respaldo');
await writeFile('contenido/respaldo.json', JSON.stringify(d));
console.log(`${d.lecturas.length} lecturas, hasta ${d.lecturas.at(-1)[0]}`, JSON.stringify([d.metales, d.sanEnrique], null, 1));
