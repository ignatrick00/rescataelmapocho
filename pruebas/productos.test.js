import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { limpiarProductos } from '../lib/productos.js';

const fila = (x) => ({ code: '7801305003658', product_name: [{ lang: 'main', text: 'Peas' }, { lang: 'es', text: ' arvejas\n' }], brands: 'Wasil, Otra', quantity: '340 g', categories_tags: ['en:legumes'], ...x });
test('arma el nombre en español, con marca y cantidad', () => {
  assert.deepEqual(limpiarProductos([fila()]), { 7801305003658: ['Arvejas, Wasil, 340 g'] });
  assert.deepEqual(limpiarProductos([fila({ product_name: [{ lang: 'main', text: 'Arvejas Wasil 340 g' }] })]), { 7801305003658: ['Arvejas Wasil 340 g'] });
});
test('marca lo que no es fruta ni verdura, solo si se sabe', () => {
  assert.equal(limpiarProductos([fila({ categories_tags: ['en:seafood', 'en:tunas'] })])['7801305003658'][1], 1);
  assert.equal(limpiarProductos([fila({ categories_tags: ['en:algo-raro'] })])['7801305003658'][1], undefined);
  assert.equal(limpiarProductos([fila({ categories_tags: null })])['7801305003658'][1], undefined);
});
test('deja fuera códigos malos y nombres vacíos', () => {
  assert.deepEqual(limpiarProductos([fila({ code: '7801305003659' }), fila({ code: '78013050' }), fila({ product_name: null }), fila({ product_name: [{ lang: 'main', text: '123' }] })]), {});
});
test('la base guardada está completa y bien escrita', async () => {
  const base = JSON.parse(await readFile(new URL('../contenido/productos-abiertos.json', import.meta.url), 'utf8'));
  assert.ok(Object.keys(base).length > 5000);
  for (const [c, [nombre]] of Object.entries(base)) assert.ok(/^780\d{10}$/.test(c) && nombre.length >= 3, c);
});
