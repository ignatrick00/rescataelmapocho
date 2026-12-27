import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cruzar, dentro, revisarProductos, zonaDe } from '../lib/comunas.js';

const cuadro = [[[-33.5, -70.7], [-33.5, -70.6], [-33.4, -70.6], [-33.4, -70.7], [-33.5, -70.7]]];
test('distingue lo que está dentro de una comuna', () => {
  assert.equal(dentro([-33.45, -70.65], cuadro), true);
  assert.equal(dentro([-33.45, -70.75], cuadro), false);
});
test('un río por el límite no cuenta como dentro', () => {
  const con = (lon) => cruzar([{ nombre: 'X', borde: cuadro }], { rio: [[-33.49, lon], [-33.45, lon], [-33.41, lon]], estaciones: [{ en: [-33.45, lon] }], canales: [] })[0];
  assert.deepEqual([con(-70.65).rio, con(-70.701).rio, con(-70.8).rio], ['dentro', 'limite', '']);
  assert.deepEqual([con(-70.701).puntos, con(-70.8).puntos], [[0], []]);
});
test('están las 52 comunas de la región', () => {
  const c = JSON.parse(readFileSync('contenido/comunas.json', 'utf8'));
  assert.equal(new Set(c.map((x) => x.nombre)).size, 52);
});

test('la zona solo es posiblemente contaminada con una muestra sobre el máximo, posterior al derrame', () => {
  const tox = { cobre: { max: 0.2 } }, c = { canales: ['Romero'] };
  const m = (valor, fecha = '2026-12-09 12:27', mas = {}) => [{ nombre: 'romero', fecha, cobre: { valor, ...mas } }];
  const nivel = (com, l) => zonaDe(com, l, tox, '2026-11-25').nivel;
  assert.equal(nivel(c, m(0.6)), 'posible');
  assert.equal(nivel(c, m(0.1)), 'bajo');
  assert.equal(nivel(c, m(0.6, '2026-05-01 10:00')), 'sin-medir');
  assert.equal(nivel(c, m(0.6, undefined, { bajo: true })), 'bajo');
  assert.equal(nivel(c, []), 'sin-medir');
  assert.equal(nivel({ canales: [] }, m(0.6)), 'sin-canales');
});
test('un producto necesita código y nombre, y cada origen una comuna conocida y la fecha de la etiqueta', () => {
  const con = (o, codigo = '7804610850320') => () => revisarProductos({ [codigo]: { nombre: 'Lechuga', origenes: [o] } }, ['Paine']);
  assert.doesNotThrow(con({ comuna: 'Paine', fecha: '2026-12-27' }));
  assert.doesNotThrow(() => revisarProductos({ 7804610850320: { nombre: 'Lechuga' } }, []));
  assert.throws(() => revisarProductos({ 7804610850320: { origenes: [] } }, []));
  assert.throws(con({ comuna: 'Pine', fecha: '2026-12-27' }));
  assert.throws(con({ comuna: 'Paine' }));
  assert.throws(con({ comuna: 'Paine', fecha: '2026-12-27' }, '12'));
});
