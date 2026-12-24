// Junta las mediciones del río desde sus fuentes oficiales. Cada fuente puede fallar por separado.
//   metales    Laboratorio Ambiental de la DGA: informes de ensayo firmados, en JSON público.
//   lecturas   Estación DGA en Los Almendros. El portal de la DGA pide captcha, así que se lee la copia
//              de esos datos que mantiene Minería Transparente.
// Se actualizan a mano: contenido/sma.json (npm run sma) y contenido/siss.json (npm run siss).
const DGA = 'https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/';
export const REPORTE = 'https://www.gob.cl/reportemapocho/';
const ESTACION = 'https://mineriatransparente.cl/data/los-bronces/mapocho.csv';
const DESDE = '2026-12-02';
export const DERRAME = '2026-11-25';

// Los informes de emergencia no siempre traen el código de estación: se reconoce por nombre o por código.
export const PUNTOS_DGA = {
  'san-francisco': [/r[ií]o san francisco (en FRA NSCA Obs\. \()?antes (del? )?(junta )?(estero )?yerba loca/i, '05721002-8'],
  'los-almendros': [/mapocho en los almendros/i, '05722002-3'],
  hualtatas: [/mapocho desp\w* de junta con estero hualtatas/i, '05730060-4'],
  colina: [/mapocho desp\w* de junta con estero colina/i, '05730058-2'],
  zanjon: [/mapocho desp\w* de junta con zanj[oó]n/i, '05737020-3'],
  'el-monte': [/mapocho en el monte/i, '05737005-K'],
};

// "23 dic 2026" o "23 de diciembre a las 19:00" → "2026-12-23" o "2026-12-23 19:00".
// Si no trae año, es la fecha más reciente que ya pasó.
export function fechaISO(s, hoy = new Date()) {
  const m = /^(\d{1,2})\s+(?:de\s+)?([a-z]{3})[a-z]*(?:\s+(?:de\s+)?(\d{4}))?(?:\s+a las\s+(\d{1,2}:\d{2}))?/i.exec(s ?? '');
  const mes = m && ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'].indexOf(m[2].toLowerCase()) + 1;
  if (!mes) throw new Error(`No se entiende la fecha "${s}"`);
  const dia = (a) => `${a}-${String(mes).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const a = hoy.getFullYear();
  const f = dia(m[3] ?? (dia(a) <= new Date(hoy.getTime() + 864e5).toISOString().slice(0, 10) ? a : a - 1));
  return m[4] ? `${f} ${m[4].padStart(5, '0')}` : f;
}

// Metales que se pueden elegir en el mapa: clave en los informes de la DGA y máximo para riego
// en mg/L (NCh 1333, tabla 1). Es el metal total, no el disuelto.
export const TOXICOS = {
  cobre: { nombre: 'Cobre', dga: 'Cu', max: 0.2 },
  manganeso: { nombre: 'Manganeso', dga: 'Mn', max: 0.2 },
  aluminio: { nombre: 'Aluminio', dga: 'Al', max: 5 },
  cobalto: { nombre: 'Cobalto', dga: 'Co', max: 0.05 },
  hierro: { nombre: 'Hierro', dga: 'Fe', max: 5 },
  cadmio: { nombre: 'Cadmio', dga: 'Cd', max: 0.01 },
  zinc: { nombre: 'Zinc', dga: 'Zn', max: 2 },
  arsenico: { nombre: 'Arsénico', dga: 'As', max: 0.1 },
  plomo: { nombre: 'Plomo', dga: 'Pb', max: 5 },
};

const num = (s) => (s === '' || s == null || !Number.isFinite(Number(s)) ? null : Number(s));

// "0,913" → { valor: 0.913 }   "< 0,007" → { valor: 0.007, bajo: true }
export function leerValor(s) {
  const m = /^(<\s*)?(\d+(?:,\d+)?)$/.exec((s ?? '').trim());
  if (!m) return null;
  return { valor: Number(m[2].replace(',', '.')), ...(m[1] && { bajo: true }) };
}

// Las muestras de los canales de riego posteriores al derrame, la más nueva de cada canal.
export function leerCanales(datos) {
  const canales = {};
  for (const inf of datos.informes) {
    inf.estaciones.forEach((est, i) => {
      const nombre = /canal\s+(.+?)\s*(?:\(|en compuerta|$)/i.exec(est.nombre)?.[1];
      const m = nombre && muestraDGA(inf, est, i);
      if (!m || m.fecha < DERRAME) return;
      const id = nombre.toLowerCase();
      if (!canales[id] || canales[id].fecha < m.fecha) canales[id] = { nombre: nombre === nombre.toUpperCase() ? nombre[0] + id.slice(1) : nombre, ...m };
    });
  }
  return Object.values(canales);
}

function muestraDGA(inf, est, i) {
  const valores = {};
  for (const [k, t] of Object.entries(TOXICOS)) {
    const v = leerValor(inf.parametros.find((p) => p.clave === t.dga && p.unidad === 'mg/L')?.valores[i]);
    if (v) valores[k] = v;
  }
  if (!valores.cobre && !valores.manganeso) return null;
  const [d, m, a] = est.fecha.split('-');
  return { fecha: `${a}-${m}-${d} ${(est.hora ?? '0:00').padStart(5, '0')}`, ...valores, informe: inf.numero, url: new URL(encodeURI(inf.archivo), DGA).href };
}

// La última muestra de cada punto y, en "historia", todas las posteriores al derrame.
export function leerDGA(datos) {
  const cuantos = (x) => Object.keys(TOXICOS).filter((k) => x[k]).length;
  const metales = {};
  const historia = {};
  for (const inf of datos.informes) {
    inf.estaciones.forEach((est, i) => {
      const id = Object.keys(PUNTOS_DGA).find((k) => PUNTOS_DGA[k][0].test(est.nombre) || PUNTOS_DGA[k][1] === est.codigo);
      const nuevo = id && muestraDGA(inf, est, i);
      if (!nuevo) return;
      const { fecha } = nuevo;
      if (fecha >= DERRAME) (historia[id] ??= []).push(nuevo);
      const previo = metales[id];
      // Si hay dos informes de la misma muestra, queda el que trae más metales.
      if (!previo || previo.fecha < fecha || (previo.fecha === fecha && cuantos(previo) < cuantos(nuevo))) metales[id] = nuevo;
    });
  }
  for (const [id, h] of Object.entries(historia)) {
    // Dos informes de la misma muestra cuentan como una: queda el más completo.
    const unicas = Object.values(h.reduce((o, m) => { if (!o[m.fecha] || cuantos(o[m.fecha]) < cuantos(m)) o[m.fecha] = m; return o; }, {}));
    metales[id] = { ...metales[id], historia: unicas.sort((a, b) => (a.fecha < b.fecha ? 1 : -1)) };
  }
  if (!metales['los-almendros']) throw new Error('El laboratorio de la DGA no trae Los Almendros');
  return metales;
}

export function leerReporte(html) {
  const t = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const m = /Manganeso en el río\s+(\d+(?:,\d+)?)\s*mg\/L en la bocatoma San Enrique.{0,400}?Dato del ([^.<]{5,50})\./.exec(t);
  if (!m) throw new Error('El Reporte Mapocho cambió de formato');
  return { manganeso: leerValor(m[1]), cuando: m[2].trim(), url: REPORTE };
}

export function leerEstacion(csv) {
  const [cab, ...filas] = csv.trim().split(/\r?\n/).map((l) => l.split(','));
  const col = Object.fromEntries(cab.map((c, i) => [c, i]));
  const lecturas = filas
    .filter((f) => f[col.fecha] >= DESDE && num(f[col.ph]) !== null)
    .map((f) => [f[col.fecha].slice(0, 16), num(f[col.ph]), num(f[col.Q]), num(f[col.ce]), num(f[col.turb])])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (lecturas.length < 100) throw new Error('La estación trae muy pocas lecturas');
  return lecturas;
}

async function pedir(url, tipo) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 (rescataelmapocho.cl)' } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r[tipo]();
}

export async function obtener() {
  const informes = pedir(`${DGA}api/datos/informes.json`, 'json');
  const fuentes = {
    lecturas: async () => leerEstacion(await pedir(ESTACION, 'text')),
    metales: async () => leerDGA(await informes),
    canales: async () => leerCanales(await informes),
  };
  const r = await Promise.allSettled(Object.values(fuentes).map((f) => f()));
  const fallas = {};
  const datos = Object.fromEntries(Object.keys(fuentes).map((k, i) => {
    if (r[i].status === 'rejected') fallas[k] = String(r[i].reason?.message);
    return [k, r[i].status === 'fulfilled' ? r[i].value : null];
  }));
  return { datos, fallas };
}
