// De dónde vienen las frutas y verduras que llegan a los mercados mayoristas.
// Fuente: boletín diario de ODEPA (Ministerio de Agricultura), un Excel por día hábil.
import { inflateRawSync } from 'node:zlib';

const DIAS = 30; // cuánto tiempo hacia atrás se muestra un producto
const DIA = 864e5;
export const boletin = (d, tipo = 'xlsx') => `https://www.odepa.gob.cl/wp-content/uploads/${d.slice(0, 4)}/${d.slice(5, 7)}/Boletin_Diario_de_Frutas_y_Hortalizas_${d.replaceAll('-', '')}.${tipo}`;
// Mercado en la página y cómo se llaman sus hojas en el boletín.
const MERCADOS = {
  'Santiago': /Lo Valledor|Vega Central|Mapocho Vta/,
  'Arica': /Agronor/,
  'La Serena': /La Palmera/,
  'Ovalle': /Solcoagro/,
  'La Calera': /Femacal/,
  'Talca': /Talca/,
  'Chillán': /Agrochillan/,
  'Concepción': /Vega Monumental/,
  'Temuco': /Vega Modelo/,
  'Puerto Montt': /Lagunita/,
};
export const RM = 'Región Metropolitana';
export const REGIONES = {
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

// De "Provincia de Quillota" a ["Valparaíso", "Quillota"]. Un origen nuevo se muestra tal cual, sin adivinar su región.
export function lugar(origen) {
  if (PAISES.includes(origen)) return [origen === 'EE.UU.' ? 'Estados Unidos' : origen, '', 'importado'];
  if (origen === RM) return [RM, '', 'rm'];
  const directo = Object.keys(REGIONES).find((r) => new RegExp(`^Región (de |del )?${r}$`).test(origen));
  const region = directo ?? Object.keys(REGIONES).find((r) => REGIONES[r].includes(origen));
  if (!region) return [origen, '', 'sin-ubicar'];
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

// Las filas de un boletín: [fecha, mercado, producto, origen].
export function leerBoletin(libro, dia) {
  const filas = [];
  for (const { nombre, filas: hoja } of leerXlsx(libro)) {
    const mercado = Object.keys(MERCADOS).find((k) => MERCADOS[k].test(nombre));
    const inicio = hoja.findIndex((f) => f.A === 'Producto');
    if (!mercado || inicio < 0) continue;
    const origen = Object.keys(hoja[inicio]).find((k) => /^Origen/.test(hoja[inicio][k]));
    const serie = hoja.slice(0, inicio).map((f) => Number(f.B)).find((x) => x > 40000);
    const fecha = serie ? new Date(Date.UTC(1899, 11, 30) + serie * DIA).toISOString().slice(0, 10) : dia;
    for (const f of hoja.slice(inicio + 1)) if (f.A && f[origen]) filas.push([fecha, mercado, f.A, f[origen]]);
  }
  if (!filas.length) throw new Error(`El boletín del ${dia} no se pudo leer: cambió el formato`);
  return filas;
}

async function bajar(dia) {
  const r = await fetch(boletin(dia), { redirect: 'manual', signal: AbortSignal.timeout(8000) });
  // Si ese día no hay boletín (feriado, o todavía no sale), ODEPA redirige a su página de error.
  if (r.status === 404 || (r.status >= 300 && r.status < 400)) return [];
  if (!r.ok) throw new Error(`ODEPA respondió ${r.status} por el ${dia}`);
  return leerBoletin(Buffer.from(await r.arrayBuffer()), dia);
}

// Suma a lo ya guardado los boletines que falten. De cada producto en cada mercado queda el último día en que llegó.
export function unir(base, filas, hoy) {
  const desde = new Date(Date.parse(hoy) - DIAS * DIA).toISOString().slice(0, 10);
  const dias = {};
  for (const [fecha, mercado, crudo, origen] of filas) {
    const p = NOMBRES[crudo] ?? crudo, x = ((dias[mercado] ??= {})[p] ??= { fecha, origenes: new Set() });
    if (fecha > x.fecha) { x.fecha = fecha; x.origenes = new Set(); }
    if (fecha === x.fecha) x.origenes.add(origen);
  }
  const hasta = filas.reduce((a, [d]) => (d > a ? d : a), base?.hasta ?? '');
  const mercados = {};
  for (const m of Object.keys(MERCADOS)) {
    const junto = { ...base?.mercados[m] };
    for (const [p, { fecha, origenes }] of Object.entries(dias[m] ?? {})) {
      if (junto[p]?.fecha > fecha) continue;
      const g = {};
      for (const o of [...origenes].sort()) {
        const [region, detalle, tipo] = lugar(o);
        const x = (g[region] ??= { region, tipo, detalle: [] });
        if (detalle && !x.detalle.includes(detalle)) x.detalle.push(detalle);
      }
      junto[p] = { fecha, de: Object.values(g).sort((a, b) => 'rcsi'.indexOf(a.tipo[0]) - 'rcsi'.indexOf(b.tipo[0])) };
    }
    mercados[m] = Object.fromEntries(Object.entries(junto).filter(([, x]) => x.fecha >= desde));
  }
  // Primero lo que llega a más mercados; lo nuevo, al final.
  const orden = base?.orden ?? Object.entries(filas.reduce((n, [, , p]) => { const k = NOMBRES[p] ?? p; n[k] = (n[k] ?? 0) + 1; return n; }, {})).sort((a, b) => b[1] - a[1]).map(([p]) => p);
  const puesto = (p) => (orden.indexOf(p) + 1 || Infinity);
  for (const m of Object.keys(mercados)) mercados[m] = Object.fromEntries(Object.entries(mercados[m]).sort(([a], [b]) => (puesto(a) === puesto(b) ? a.localeCompare(b, 'es') : puesto(a) - puesto(b))));
  return { hasta, boletin: boletin(hasta, 'pdf'), orden, mercados };
}

export const hoyEnChile = () => new Date().toLocaleDateString('sv', { timeZone: 'America/Santiago' });
export async function alDia(base, hoy = hoyEnChile()) {
  const inicio = Math.max(Date.parse(hoy) - DIAS * DIA, base ? Date.parse(base.hasta) + DIA : 0);
  const dias = [];
  for (let t = inicio; t <= Date.parse(hoy); t += DIA) if (new Date(t).getUTCDay() % 6) dias.push(new Date(t).toISOString().slice(0, 10));
  const partes = await Promise.allSettled(dias.map(bajar));
  const fallas = partes.filter((x) => x.status === 'rejected').map((x) => String(x.reason?.message ?? x.reason));
  return { datos: unir(base, partes.flatMap((x) => x.value ?? []), hoy), fallas };
}
