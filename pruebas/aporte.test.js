import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/aporte.js';
import ideas from '../api/ideas.js';

async function enviar(body, { method = 'POST', tipo = 'application/json' } = {}) {
  const res = { setHeader() {}, status(c) { this.codigo = c; return this; }, json(j) { this.cuerpo = j; return this; } };
  await handler({ method, headers: { 'content-type': tipo }, body }, res);
  return res;
}

test('guarda el dato como texto literal y descarta robots y envíos vacíos', async (t) => {
  process.env.APORTES_REPO = 'dueño/privado';
  process.env.APORTES_TOKEN = 'de-prueba';
  const llamadas = [];
  t.mock.method(globalThis, 'fetch', async (url, op) => { llamadas.push([url, JSON.parse(op.body)]); return { ok: true }; });

  assert.equal((await enviar({ dato: 'corto' })).codigo, 400);
  assert.equal((await enviar({ dato: 'Manganeso medido hoy', web: 'spam' })).codigo, 200);
  assert.equal((await enviar({}, { method: 'GET' })).codigo, 405);
  assert.equal((await enviar('x', { tipo: 'text/plain' })).codigo, 415);
  assert.equal(llamadas.length, 0);

  assert.equal((await enviar({ dato: 'Vi espuma\r@alguien ![x](http://y)' })).codigo, 200);
  assert.match(llamadas[0][0], /repos\/dueño\/privado\/issues$/);
  assert.match(llamadas[0][1].body, /\n    @alguien !\[x\]/);
  assert.match(llamadas[0][1].body, /Sin fuente/);
});

test('un comentario queda pendiente y solo se muestra aprobado', async (t) => {
  process.env.APORTES_REPO = 'dueño/privado';
  process.env.APORTES_TOKEN = 'de-prueba';
  let guardado;
  const fila = (number, labels) => ({ number, title: guardado.title, body: guardado.body, state: 'open', labels: labels.map((name) => ({ name })) });
  t.mock.method(globalThis, 'fetch', async (url, op) => {
    if (op.method === 'POST') { guardado = JSON.parse(op.body); return { ok: true }; }
    return { ok: true, json: async () => [fila(5, []), fila(6, ['publicada'])] };
  });
  assert.equal((await enviar({ tipo: 'comentario', sobre: 'x', dato: 'Muy buena' })).codigo, 400);
  assert.equal((await enviar({ tipo: 'comentario', sobre: 'p2', dato: 'Muy buena' })).codigo, 200);
  assert.equal(guardado.title, 'Comentario en p2: Muy buena');
  const res = { setHeader() {}, status() { return this; }, json(j) { this.cuerpo = j; } };
  await ideas({ method: 'GET' }, res);
  assert.deepEqual(res.cuerpo, { ideas: [], comentarios: { p2: ['Muy buena'] }, ayudas: {} });
});

test('avisa si falta la configuración', async () => {
  delete process.env.APORTES_TOKEN;
  assert.equal((await enviar({ dato: 'Manganeso medido hoy' })).codigo, 503);
});

test('una idea entra como "Idea:" y solo se muestra con la etiqueta publicada', async (t) => {
  process.env.APORTES_REPO = 'dueño/privado';
  process.env.APORTES_TOKEN = 'de-prueba';
  let guardada;
  const fila = (number, labels) => ({ number, title: guardada.title, body: guardada.body, state: 'open', labels: labels.map((name) => ({ name })) });
  t.mock.method(globalThis, 'fetch', async (url, op) => {
    if (op.method === 'POST') { guardada = JSON.parse(op.body); return { ok: true }; }
    return { ok: true, json: async () => [fila(1, []), fila(2, ['publicada'])] };
  });
  assert.equal((await enviar({ tipo: 'idea', title: 'Humedales', que: 'Probar humedales\nen la cuenca' })).codigo, 200);
  assert.equal(guardada.title, 'Idea: Humedales');
  const res = { setHeader() {}, status() { return this; }, json(j) { this.cuerpo = j; } };
  await ideas({ method: 'GET' }, res);
  assert.deepEqual(res.cuerpo.ideas, [{ id: 'p2', titulo: 'Humedales', texto: 'Probar humedales\nen la cuenca', estado: 'propuesta' }]);
});

test('de quien ofrece ayuda se publica solo el número, y solo si se aprobó', async (t) => {
  process.env.APORTES_REPO = 'dueño/privado';
  process.env.APORTES_TOKEN = 'de-prueba';
  let guardada;
  const fila = (number, labels) => ({ number, title: guardada.title, body: guardada.body, state: 'open', labels: labels.map((name) => ({ name })) });
  t.mock.method(globalThis, 'fetch', async (url, op) => {
    if (op.method === 'POST') { guardada = JSON.parse(op.body); return { ok: true }; }
    return { ok: true, json: async () => [fila(7, []), fila(8, ['publicada'])] };
  });
  assert.equal((await enviar({ tipo: 'ayuda', dato: 'Sé de química' })).codigo, 400);
  assert.equal((await enviar({ tipo: 'ayuda', sobre: 'g4', dato: 'Sé de química', contacto: 'ana@ejemplo.cl' })).codigo, 200);
  assert.equal(guardada.title, 'Ayuda en g4: Sé de química');
  assert.match(guardada.body, /\n    ana@ejemplo\.cl/);
  const res = { setHeader() {}, status() { return this; }, json(j) { this.cuerpo = j; } };
  await ideas({ method: 'GET' }, res);
  assert.deepEqual(res.cuerpo, { ideas: [], comentarios: {}, ayudas: { g4: 1 } });
  assert.doesNotMatch(JSON.stringify(res.cuerpo), /química|ejemplo/);
});
