import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lugar } from '../herramientas/frutas.mjs';

test('ubica cada origen de ODEPA en su región o país', () => {
  assert.deepEqual(lugar('Provincia de Melipilla'), ['Región Metropolitana', 'Melipilla', 'rm']);
  assert.deepEqual(lugar('Provincia del Elquí'), ['Coquimbo', 'Elqui', 'chile']);
  assert.deepEqual(lugar("Región de O'Higgins"), ["O'Higgins", '', 'chile']);
  assert.deepEqual(lugar('Región del Bíobío'), ['Biobío', '', 'chile']);
  assert.deepEqual(lugar('EE.UU.'), ['Estados Unidos', '', 'importado']);
  assert.throws(() => lugar('Lugar inventado'), /Origen desconocido/);
});
test('cada fruta publicada tiene fecha y al menos un origen', () => {
  const d = JSON.parse(readFileSync(new URL('../contenido/frutas.json', import.meta.url)));
  for (const m of Object.values(d.mercados)) for (const [p, x] of Object.entries(m)) assert.ok(x.fecha <= d.hasta && x.de.length, p);
});
