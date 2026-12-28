// Baja los nombres de los productos con código de barras chileno (parten con 780) desde Open Food Facts.
// Es una base abierta hecha por la gente, con licencia ODbL. No trae la comuna de origen: esa sale de las etiquetas, en productos.json.
// Uso: npm run productos            (demora unos minutos)
import { readFile, writeFile } from 'node:fs/promises';
import { limpiarProductos } from '../lib/productos.js';

const POR_PAGINA = 100;
const url = (offset) => `https://datasets-server.huggingface.co/filter?${new URLSearchParams({ dataset: 'openfoodfacts/product-database', config: 'default', split: 'food', where: `"code" LIKE '780%'`, offset, length: POR_PAGINA })}`;
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
async function pagina(offset) {
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(url(offset), { headers: { 'User-Agent': 'rescataelmapocho' }, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`Respondió ${r.status}`);
      const d = await r.json();
      if (d.partial) throw new Error('La base respondió incompleta');
      return d;
    } catch (e) {
      if (intento === 6) throw e;
      await esperar(3000 * intento);
    }
  }
}
const primera = await pagina(0), filas = [...primera.rows], faltan = [];
for (let o = POR_PAGINA; o < primera.num_rows_total; o += POR_PAGINA) faltan.push(o);
await Promise.all([1, 2, 3, 4].map(async () => { while (faltan.length) filas.push(...(await pagina(faltan.shift())).rows); }));
const productos = limpiarProductos(filas.map((f) => f.row));
const archivo = new URL('../contenido/productos-abiertos.json', import.meta.url);
const antes = Object.keys(JSON.parse(await readFile(archivo, 'utf8').catch(() => '{}'))).length, ahora = Object.keys(productos).length;
if (ahora < antes * .8) throw new Error(`Llegaron ${ahora} productos y teníamos ${antes}. No se cambia nada.`);
await writeFile(archivo, `{\n${Object.entries(productos).map(([c, p]) => `${JSON.stringify(c)}:${JSON.stringify(p)}`).join(',\n')}\n}\n`);
console.log(`${ahora} productos.`);
