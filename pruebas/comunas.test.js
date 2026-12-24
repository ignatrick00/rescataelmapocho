import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cruzar, dentro } from '../lib/comunas.js';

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
