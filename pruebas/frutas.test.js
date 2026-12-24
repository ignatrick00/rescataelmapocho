import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lugar, unir } from '../lib/frutas.js';

test('ubica cada origen de ODEPA en su región o país', () => {
  assert.deepEqual(lugar('Provincia de Melipilla'), ['Región Metropolitana', 'Melipilla', 'rm']);
  assert.deepEqual(lugar('Provincia del Elquí'), ['Coquimbo', 'Elqui', 'chile']);
  assert.deepEqual(lugar("Región de O'Higgins"), ["O'Higgins", '', 'chile']);
  assert.deepEqual(lugar('Región del Bíobío'), ['Biobío', '', 'chile']);
  assert.deepEqual(lugar('EE.UU.'), ['Estados Unidos', '', 'importado']);
  assert.deepEqual(lugar('Lugar inventado'), ['Lugar inventado', '', 'sin-ubicar']);
});
test('cada fruta publicada tiene fecha y al menos un origen', () => {
  const d = JSON.parse(readFileSync(new URL('../contenido/frutas.json', import.meta.url)));
  for (const m of Object.values(d.mercados)) for (const [p, x] of Object.entries(m)) assert.ok(x.fecha <= d.hasta && x.de.length, p);
});
test('un boletín nuevo reemplaza el origen y lo que lleva más de 30 días sale', () => {
  const viejo = (fecha) => ({ fecha, de: [{ region: 'Maule', tipo: 'chile', detalle: [] }] });
  const base = { hasta: '2026-12-24', orden: ['Palta', 'Kiwi', 'Coco'], mercados: { Santiago: { Palta: viejo('2026-12-24'), Kiwi: viejo('2026-12-22'), Coco: viejo('2026-11-20') } } };
  const d = unir(base, [['2026-12-28', 'Santiago', 'Palta', 'Provincia de Quillota'], ['2026-12-28', 'Santiago', 'Palta', 'Perú']], '2026-12-28');
  assert.equal(d.hasta, '2026-12-28');
  assert.deepEqual(Object.keys(d.mercados.Santiago), ['Palta', 'Kiwi']);
  assert.deepEqual(d.mercados.Santiago.Palta, { fecha: '2026-12-28', de: [{ region: 'Valparaíso', tipo: 'chile', detalle: ['Quillota'] }, { region: 'Perú', tipo: 'importado', detalle: [] }] });
  assert.equal(d.mercados.Santiago.Kiwi.fecha, '2026-12-22');
});
