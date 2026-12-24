// De dónde vienen las frutas y verduras que llegan a cada mercado mayorista: npm run frutas
// Fuente: ODEPA (Ministerio de Agricultura), datos abiertos CC BY y boletín diario.
// Los datos abiertos salen una vez por semana; los días que faltan se leen del boletín.
import { writeFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';

const DESDE = '2026-12-01';
const CSV = 'https://datos.odepa.gob.cl/dataset/33f10516-acbe-4446-b633-68244b9b6b26/resource/580beca0-e87e-4dd4-9e8a-0bd92773f4a6/download/precio_mayorista_fruta-hortaliza_2026.csv';
const BOLETIN = (d) => `https://www.odepa.gob.cl/wp-content/uploads/${d.slice(0, 4)}/${d.slice(5, 7)}/Boletin_Diario_de_Frutas_y_Hortalizas_${d.replaceAll('-', '')}.xlsx`;
// Mercado en la página: [nombre en los datos abiertos, nombre de la hoja en el boletín]
const MERCADOS = {
  'Santiago': [/Lo Valledor|Vega Central|Mapocho venta directa/, /Lo Valledor|Vega Central|Mapocho Vta/],
  'Arica': [/Agrícola del Norte/, /Agronor/],
  'La Serena': [/La Palmera/, /La Palmera/],
  'Ovalle': [/Limarí/, /Solcoagro/],
  'La Calera': [/Femacal/, /Femacal/],
  'Talca': [/Talca/, /Talca/],
  'Chillán': [/Chillán/, /Agrochillan/],
  'Concepción': [/Vega Monumental/, /Vega Monumental/],
  'Temuco': [/Vega Modelo/, /Vega Modelo/],
  'Puerto Montt': [/Lagunitas/, /Lagunita/],
};
const RM = 'Región Metropolitana';
const REGIONES = {
  'Arica y Parinacota': ['Valle de Azapa', 'Provincia de Arica'], 'Tarapacá': ['Valle de Camiña'], 'Atacama': ['Provincia de Copiapó', 'Provincia de Huasco', 'Copiapó-Vallenar', 'Valle de Huasco'],
  'Coquimbo': ['Provincia de Limarí', 'Provincia del Elqui', 'Provincia del Elquí', 'Provincia de Choapa', 'Illapel', 'Coquimbo', 'Pan de Azúcar'],
  'Valparaíso': ['Provincia de Quillota', 'Provincia de San Felipe de Aconcagua', 'Provincia de Los Andes', 'Provincia de Petorca', 'Provincia de Marga Marga', 'Cabildo', 'Limache', 'Hijuelas', 'Llay Llay', 'La Cruz', 'La Ligua', 'Provincia de San Antonio'],
  [RM]: ['Provincia de Santiago', 'Provincia de Chacabuco', 'Provincia de Melipilla', 'Provincia de Talagante', 'Provincia de Maipo', 'Provincia de Cordillera', 'Paine'],
  "O'Higgins": ['Provincia de Cachapoal', 'Provincia de Colchagua', 'Provincia de Cardenal Caro'],
  'Maule': ['Provincia de Curicó', 'Provincia de Linares', 'Provincia de Talca', 'Provincia de Cauquenes'], 'Ñuble': ['Provincia de Diguillín', 'Provincia de Punilla', 'Provincia de Itata', 'Quillón', 'Chillán'],
  'Biobío': ['Provincia de Arauco', 'Provincia del Biobío', 'Región del Bíobío', 'Provincia de Concepción'], 'La Araucanía': ['Provincia de Cautín', 'Provincia de Malleco', 'Angol', 'Carahue'],
  'Los Ríos': ['Provincia de Valdivia', 'Provincia del Ranco'], 'Los Lagos': ['Provincia de Llanquihue', 'Provincia de Osorno', 'Provincia de Chiloé', 'Provincia de Palena'],
};
const PAISES = ['Argentina', 'Bolivia', 'Brasil', 'China', 'Colombia', 'Costa Rica', 'Ecuador', 'España', 'EE.UU.', 'Italia', 'México', 'Nueva Zelandia', 'Perú'];
const NOMBRES = { 'Arándano (blue)': 'Arándano', Sandia: 'Sandía', 'Arveja Verde': 'Arveja', 'Pepino ensalada': 'Pepino' };

// De "Provincia de Quillota" a ["Valparaíso", "Quillota"]. Si aparece un origen nuevo, avisa en vez de adivinar.
export function lugar(origen) {
  if (PAISES.includes(origen)) return [origen === 'EE.UU.' ? 'Estados Unidos' : origen, '', 'importado'];
  if (origen === RM) return [RM, '', 'rm'];
  const directo = Object.keys(REGIONES).find((r) => new RegExp(`^Región (de |del )?${r}$`).test(origen));
  const region = directo ?? Object.keys(REGIONES).find((r) => REGIONES[r].includes(origen));
  if (!region) throw new Error(`Origen desconocido en ODEPA: "${origen}". Agrégalo en herramientas/frutas.mjs`);
  return [region, directo || origen.startsWith('Región') ? '' : origen.replace(/^Provincia (de |del )/, '').replace('Elquí', 'Elqui'), region === RM ? 'rm' : 'chile'];
}

// Lee un xlsx (un zip con XML) sin instalar nada.
const limpio = (t) => t.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
export function leerXlsx(b) {
  const f = {};
  const fin = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  for (let n = b.readUInt16LE(fin + 10), p = b.readUInt32LE(fin + 16); n--;) {
    const largo = b.readUInt16LE(p + 28), o = b.readUInt32LE(p + 42);
    const i = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28), datos = b.subarray(i, i + b.readUInt32LE(p + 20));
    f[b.toString('utf8', p + 46, p + 46 + largo)] = () => (b.readUInt16LE(o + 8) ? inflateRawSync(datos) : datos).toString();
    p += 46 + largo + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  const texto = (x) => limpio([...x.matchAll(/<t(?:\s[^>]*)?>([^<]*)/g)].map((m) => m[1]).join(''));
  const comunes = (f['xl/sharedStrings.xml']?.().match(/<si>.*?<\/si>/gs) ?? []).map(texto);
  const rutas = Object.fromEntries([...f['xl/_rels/workbook.xml.rels']().matchAll(/<Relationship [^>]+>/g)].map(([r]) => [r.match(/ Id="([^"]+)/)[1], r.match(/Target="([^"]+)/)[1]]));
  return [...f['xl/workbook.xml']().matchAll(/<sheet [^>]+>/g)].map(([h]) => {
    const xml = f[`xl/${rutas[h.match(/r:id="([^"]+)/)[1]].replace(/^\/?(xl\/)?/, '')}`]();
    const filas = [...xml.matchAll(/<row[^>]*>(.*?)<\/row>/gs)].map(([, r]) => Object.fromEntries([...r.matchAll(/<c ([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)].map(([, a, v = '']) => {
      const crudo = v.match(/<v>([^<]*)/)?.[1];
      return [a.match(/r="([A-Z]+)/)[1], /t="s"/.test(a) ? comunes[crudo] : crudo === undefined ? texto(v) : limpio(crudo)];
    })));
    return { nombre: limpio(h.match(/ name="([^"]+)/)[1]), filas };
  });
}

async function bajar(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(60000) }).catch((e) => e);
    if (r.ok) return Buffer.from(await r.arrayBuffer());
    if (r.status === 404) return null;
    if (i === 2) throw new Error(`ODEPA no respondió: ${r.status ?? r.message}`);
  }
}

async function principal() {
  const filas = []; // [fecha, mercado, producto, origen]
  const csv = (await bajar(CSV)).toString('utf8');
  for (const l of csv.split('\n').slice(1)) {
    if (l.slice(1, 11) < DESDE) continue;
    const c = l.trim().slice(1, -1).split('","');
    if (c.length < 10) continue;
    const m = Object.keys(MERCADOS).find((k) => MERCADOS[k][0].test(c[3]));
    if (!m) throw new Error(`Mercado desconocido: ${c[3]}`);
    filas.push([c[0], m, c[5], c[9]]);
  }
  let ultimo = filas.reduce((a, [d]) => (d > a ? d : a), DESDE), boletin = '';
  const hoy = new Date().toLocaleDateString('sv', { timeZone: 'America/Santiago' });
  for (let t = Date.parse(ultimo) + 864e5; t <= Date.parse(hoy); t += 864e5) {
    const d = new Date(t).toISOString().slice(0, 10);
    if ([0, 6].includes(new Date(t).getUTCDay())) continue;
    const libro = await bajar(BOLETIN(d));
    if (!libro) continue;
    let leidas = 0;
    for (const { nombre, filas: hoja } of leerXlsx(libro)) {
      const m = Object.keys(MERCADOS).find((k) => MERCADOS[k][1].test(nombre));
      const inicio = hoja.findIndex((f) => f.A === 'Producto');
      if (!m || inicio < 0) continue;
      const colOrigen = Object.keys(hoja[inicio]).find((k) => /^Origen/.test(hoja[inicio][k]));
      const serie = hoja.slice(0, inicio).map((f) => Number(f.B)).find((x) => x > 40000);
      const dia = serie ? new Date(Date.UTC(1899, 11, 30) + serie * 864e5).toISOString().slice(0, 10) : d;
      for (const f of hoja.slice(inicio + 1)) if (f.A && f[colOrigen]) { filas.push([dia, m, f.A, f[colOrigen]]); leidas++; }
    }
    if (!leidas) throw new Error(`El boletín del ${d} no se pudo leer: cambió el formato`);
    boletin = d; ultimo = d;
  }
  // De cada producto en cada mercado, los orígenes del último día en que llegó.
  const mercados = {}, veces = {};
  for (const [d, m, p0, o] of filas) {
    const p = NOMBRES[p0] ?? p0, x = ((mercados[m] ??= {})[p] ??= { fecha: d, origenes: new Set() });
    if (d > x.fecha) { x.fecha = d; x.origenes = new Set(); }
    if (d === x.fecha) x.origenes.add(o);
    veces[p] = (veces[p] ?? 0) + 1;
  }
  const orden = Object.keys(veces).sort((a, b) => veces[b] - veces[a]);
  const salida = { hasta: ultimo, boletin: boletin && BOLETIN(boletin).replace('.xlsx', '.pdf'), productos: orden, mercados: {} };
  for (const m of Object.keys(MERCADOS)) {
    salida.mercados[m] = Object.fromEntries(orden.filter((p) => mercados[m]?.[p]).map((p) => {
      const g = {};
      for (const o of [...mercados[m][p].origenes].sort()) {
        const [region, detalle, tipo] = lugar(o);
        const x = (g[region] ??= { region, tipo, detalle: [] });
        if (detalle && !x.detalle.includes(detalle)) x.detalle.push(detalle);
      }
      return [p, { fecha: mercados[m][p].fecha, de: Object.values(g).sort((a, b) => 'rci'.indexOf(a.tipo[0]) - 'rci'.indexOf(b.tipo[0])) }];
    }));
  }
  await writeFile('contenido/frutas.json', `${JSON.stringify(salida).replace(/("[^"]+":\{"fecha")/g, '\n$1')}\n`);
  console.log(`Listo: ${orden.length} productos en ${Object.keys(MERCADOS).length} mercados, hasta el ${ultimo}.`);
}
if (process.argv[1] === new URL(import.meta.url).pathname || decodeURIComponent(new URL(import.meta.url).pathname) === process.argv[1]) await principal();
