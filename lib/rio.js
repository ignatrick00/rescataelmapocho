// Junta las mediciones del río desde sus fuentes oficiales. Cada fuente puede fallar por separado.
//   metales    Laboratorio Ambiental de la DGA: informes de ensayo firmados, en JSON público.
//   sanEnrique Reporte Mapocho del Gobierno, con el manganeso que informa la SISS.
//   lecturas   Estación DGA en Los Almendros. El portal de la DGA pide captcha, así que se lee la copia
//              de esos datos que mantiene Minería Transparente.
// Los reportes de Anglo American a la SMA están en contenido/sma.json (npm run sma).
const DGA = 'https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/';
const REPORTE = 'https://www.gob.cl/reportemapocho/';
const ESTACION = 'https://mineriatransparente.cl/data/los-bronces/mapocho.csv';
const DESDE = '2026-12-02';

// Los informes de emergencia no siempre traen el código de estación: se reconoce por nombre o por código.
export const PUNTOS_DGA = {
  'san-francisco': [/r[ií]o san francisco antes (del? )?(estero )?yerba loca/i, '05721002-8'],
  'los-almendros': [/mapocho en los almendros/i, '05722002-3'],
  hualtatas: [/mapocho desp\w* de junta con estero hualtatas/i, '05730060-4'],
  colina: [/mapocho desp\w* de junta con estero colina/i, '05730058-2'],
  zanjon: [/mapocho desp\w* de junta con zanj[oó]n/i, '05737020-3'],
  'el-monte': [/mapocho en el monte/i, '05737005-K'],
};

const num = (s) => (s === '' || s == null || !Number.isFinite(Number(s)) ? null : Number(s));

// "0,913" → { valor: 0.913 }   "< 0,007" → { valor: 0.007, bajo: true }
export function leerValor(s) {
  const m = /^(<\s*)?(\d+(?:,\d+)?)$/.exec((s ?? '').trim());
  if (!m) return null;
  return { valor: Number(m[2].replace(',', '.')), ...(m[1] && { bajo: true }) };
}

export function leerDGA(datos) {
  const metales = {};
  for (const inf of datos.informes) {
    const param = (clave) => inf.parametros.find((p) => p.clave === clave && p.unidad === 'mg/L');
    const cu = param('Cu'), mn = param('Mn');
    inf.estaciones.forEach((est, i) => {
      const id = Object.keys(PUNTOS_DGA).find((k) => PUNTOS_DGA[k][0].test(est.nombre) || PUNTOS_DGA[k][1] === est.codigo);
      const cobre = leerValor(cu?.valores[i]), manganeso = leerValor(mn?.valores[i]);
      if (!id || (!cobre && !manganeso)) return;
      const [d, m, a] = est.fecha.split('-');
      const fecha = `${a}-${m}-${d} ${est.hora.padStart(5, '0')}`;
      const previo = metales[id];
      // Si hay dos informes de la misma muestra, queda el que trae más metales.
      const cuantos = (x) => (x.cobre ? 1 : 0) + (x.manganeso ? 1 : 0);
      const nuevo = { fecha, cobre, manganeso, informe: inf.numero, url: new URL(encodeURI(inf.archivo), DGA).href };
      if (!previo || previo.fecha < fecha || (previo.fecha === fecha && cuantos(previo) < cuantos(nuevo))) metales[id] = nuevo;
    });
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
  const fuentes = {
    lecturas: async () => leerEstacion(await pedir(ESTACION, 'text')),
    metales: async () => leerDGA(await pedir(`${DGA}api/datos/informes.json`, 'json')),
    sanEnrique: async () => leerReporte(await pedir(REPORTE, 'text')),
  };
  const r = await Promise.allSettled(Object.values(fuentes).map((f) => f()));
  const fallas = {};
  const datos = Object.fromEntries(Object.keys(fuentes).map((k, i) => {
    if (r[i].status === 'rejected') fallas[k] = String(r[i].reason?.message);
    return [k, r[i].status === 'fulfilled' ? r[i].value : null];
  }));
  return { datos, fallas };
}
