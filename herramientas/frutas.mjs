// Rehace la copia guardada del origen de frutas y verduras: npm run frutas
// La página lee sola los boletines nuevos en /api/frutas; esta copia es el punto de partida y el respaldo.
import { writeFile } from 'node:fs/promises';
import { alDia } from '../lib/frutas.js';

const { datos, fallas } = await alDia(null);
if (fallas.length) throw new Error(fallas.join('\n'));
await writeFile('contenido/frutas.json', `${JSON.stringify(datos).replace(/("[^"]+":\{"fecha")/g, '\n$1')}\n`);
console.log(`Listo: ${datos.orden.length} productos, hasta el ${datos.hasta}.`);
