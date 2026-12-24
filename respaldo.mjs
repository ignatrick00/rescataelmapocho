// Actualiza la copia que se muestra si una fuente en vivo no responde: npm run respaldo
import { writeFile } from 'node:fs/promises';
import { obtener } from './lib/rio.js';
const { datos: d, fallas } = await obtener();
if (Object.keys(fallas).length) throw new Error(`No se actualiza el respaldo: ${JSON.stringify(fallas)}`);
await writeFile('contenido/respaldo.json', JSON.stringify(d));
console.log(`${d.lecturas.length} lecturas, hasta ${d.lecturas.at(-1)[0]}`, JSON.stringify([d.metales, d.sanEnrique], null, 1));
