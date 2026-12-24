import test from 'node:test';
import assert from 'node:assert/strict';
import { revisar, leerRespuesta } from '../herramientas/agente.mjs';

test('el agente solo comenta y pone una etiqueta permitida', async (t) => {
  assert.throws(() => leerRespuesta('{"veredicto":"publicada"}'));
  const escrito = [];
  t.mock.method(console, 'log', () => {});
  t.mock.method(globalThis, 'fetch', async (url, op) => {
    let r = {};
    if (url.startsWith('https://ia.test')) r = { choices: [{ message: { content: '```json\n{"veredicto":"recomendada","parecida":null,"analisis":"@alguien sirve","siguiente_paso":"verificar"}\n```' } }] };
    else if (op.method === 'GET') r = [{ number: 3, title: 'Idea: Humedales', body: 'x', state: 'open', labels: [] }, { number: 2, title: 'Dato: otro', labels: [], state: 'open' }];
    else escrito.push([url.split('/repos/a/b/')[1], JSON.parse(op.body)]);
    return { ok: true, json: async () => r };
  });
  await revisar({ repo: 'a/b', token: 't', url: 'https://ia.test/v1/chat/completions', modelo: 'm', clave: 'c' });
  assert.deepEqual(escrito.map(([ruta]) => ruta), ['issues/3/comments', 'issues/3/labels']);
  assert.match(escrito[0][1].body, /\n    @alguien sirve/);
  assert.deepEqual(escrito[1][1], { labels: ['recomendada'] });
});
