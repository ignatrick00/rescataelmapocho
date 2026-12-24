// Actualiza la copia que se muestra si la fuente en vivo no responde: npm run respaldo
import { writeFile } from 'node:fs/promises';
import { obtener } from './lib/rio.js';
const d = await obtener();
await writeFile('contenido/respaldo.json', JSON.stringify(d));
console.log(`${d.lecturas.length} lecturas, hasta ${d.lecturas.at(-1)[0]}`);
