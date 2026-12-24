import test from 'node:test';
import assert from 'node:assert/strict';
import { leerValor, leerDGA, leerCanales, leerReporte, fechaISO, PUNTOS_DGA } from '../lib/rio.js';

test('lee números chilenos y límites de detección', () => {
  assert.deepEqual(leerValor('0,913'), { valor: 0.913 });
  assert.deepEqual(leerValor('< 0,007'), { valor: 0.007, bajo: true });
  assert.equal(leerValor('-'), null);
});

test('reconoce el mismo punto aunque la DGA lo escriba distinto', () => {
  const [sf] = PUNTOS_DGA['san-francisco'];
  for (const n of ['Río San Francisco antes Estero Yerba Loca', 'Río San Francisco antes de Estero Yerba Loca', 'Rio San Francisco antes de Yerba Loca', 'RÍO SAN FRANCISCO ANTES ESTERO YERBA LOCA']) assert.match(n, sf);
  assert.doesNotMatch('Estero Yerba loca antes de Junta San Francisco', sf);
  assert.match('MP-2.2 NSCA OBS- RÍO MAPOCHO DESPUES DE JUNTA CON ESTERO COLINA', PUNTOS_DGA.colina[0]);
  assert.match('MP-2.1 NSCA OBS- RIO MAPOCHO DESP DE JUNTA CON ESTERO HUALTATAS', PUNTOS_DGA.hualtatas[0]);
});

test('se queda con la muestra más nueva y no mezcla estaciones', () => {
  const inf = (numero, fecha, cu) => ({
    numero, archivo: `api/informes/${numero}.pdf`,
    estaciones: [{ nombre: 'Otra', fecha, hora: '9:00' }, { nombre: 'Río Mapocho en Los Almendros', fecha, hora: '9:05' }],
    parametros: [{ clave: 'Cu', unidad: 'mg/L', valores: ['99,0', cu] }],
  });
  const m = leerDGA({ informes: [inf('2', '17-12-2026', '1,380'), inf('1', '04-12-2026', '4,200')] })['los-almendros'];
  assert.equal(m.cobre.valor, 1.38);
  assert.equal(m.fecha, '2026-12-17 09:05');
});

test('lee el manganeso del Reporte Mapocho y avisa si cambia el formato', () => {
  const r = leerReporte("<div>Manganeso en el río</div><div>0,921mg/L en la bocatoma San Enrique.</div><p>Subió.</p><small>Fuente: SISS · Dato del 23 de diciembre a las 19:00.</small>");
  assert.equal(r.manganeso.valor, 0.921);
  assert.equal(r.cuando, '23 de diciembre a las 19:00');
  assert.throws(() => leerReporte('<p>otra cosa</p>'));
});

test('entiende las fechas escritas a mano', () => {
  const hoy = new Date('2027-01-02T12:00:00Z');
  assert.equal(fechaISO('23 dic 2026'), '2026-12-23');
  assert.equal(fechaISO('23 de diciembre a las 9:00', hoy), '2026-12-23 09:00');
  assert.equal(fechaISO('1 de enero a las 19:00', hoy), '2027-01-01 19:00');
  assert.throws(() => fechaISO('ayer'));
});

test('lee todos los tóxicos y deja fuera los que no se midieron', () => {
  const m = leerDGA({ informes: [{
    numero: '9', archivo: 'api/informes/9.pdf',
    estaciones: [{ nombre: 'Río Mapocho en Los Almendros', fecha: '17-12-2026', hora: '9:05' }],
    parametros: [['Cu', '1,380'], ['As', '0,005'], ['Cd', '< 0,007'], ['Pb', '*']].map(([clave, v]) => ({ clave, unidad: 'mg/L', valores: [v] })),
  }] })['los-almendros'];
  assert.equal(m.arsenico.valor, 0.005);
  assert.deepEqual(m.cadmio, { valor: 0.007, bajo: true });
  assert.equal('plomo' in m, false);
});

test('guarda la historia desde el derrame y separa los canales de riego', () => {
  const inf = (numero, fecha, nombre, cu) => ({ numero, archivo: 'api/informes/x.pdf', estaciones: [{ nombre, fecha, hora: '9:05' }], parametros: [{ clave: 'Cu', unidad: 'mg/L', valores: [cu] }] });
  const datos = { informes: [
    inf('1', '01-06-2026', 'Río Mapocho en Los Almendros', '0,010'),
    inf('2', '04-12-2026', 'P5- Río Mapocho en Los Almendros', '4,200'),
    inf('3', '17-12-2026', 'RIO MAPOCHO EN LOS ALMENDROS', '1,380'),
    inf('4', '26-11-2026', 'P3 - Río San Francisco en FRA NSCA Obs. (antes junta estero Yerba Loca)', '12,700'),
    inf('5', '09-12-2026', 'P5- Canal Paico (Bidón 2)', '0,598'),
  ] };
  const m = leerDGA(datos);
  assert.deepEqual(m['los-almendros'].historia.map((x) => x.cobre.valor), [1.38, 4.2]);
  assert.equal(m['san-francisco'].cobre.valor, 12.7);
  assert.deepEqual(leerCanales(datos).map((x) => [x.nombre, x.cobre.valor]), [['Paico', 0.598]]);
});
