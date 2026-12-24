// Lee los datos que publica Minería Transparente y los deja en un formato corto.
// Origen: estación DGA "Río Mapocho en Los Almendros" y reportes de laboratorio entregados a la SMA.
const BASE = 'https://mineriatransparente.cl/data/los-bronces';
const DESDE = '2026-12-02';

export function leerCSV(texto) {
  const filas = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ',') { fila.push(campo); campo = ''; }
    else if (c === '\n') { fila.push(campo.replace(/\r$/, '')); filas.push(fila); fila = []; campo = ''; }
    else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  const [cab, ...resto] = filas;
  return resto.filter((f) => f.length === cab.length).map((f) => Object.fromEntries(cab.map((k, i) => [k, f[i]])));
}

const num = (s) => (s === '' || s == null || !Number.isFinite(Number(s)) ? null : Number(s));

export function resumir(csvEstacion, csvLab) {
  const lecturas = leerCSV(csvEstacion)
    .filter((f) => f.fecha >= DESDE && num(f.ph) !== null)
    .map((f) => [f.fecha.slice(0, 16), num(f.ph), num(f.Q), num(f.ce), num(f.turb)])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (lecturas.length < 100) throw new Error('La estación trae muy pocas lecturas');

  // Último valor de cada metal por lugar, solo de reportes oficiales del expediente de la SMA.
  const laboratorio = {};
  for (const f of leerCSV(csvLab)) {
    if (!f.url.startsWith('https://snifa.sma.gob.cl/') || f.unidad !== 'mg/L') continue;
    if (!['Cobre', 'Manganeso total'].includes(f.parametro) || num(f.valor) === null) continue;
    const lugar = (laboratorio[f.lugar] ??= {});
    const cuando = `${f.fecha} ${f.hora}`.trim();
    if (!lugar[f.parametro] || lugar[f.parametro].cuando < cuando) {
      lugar[f.parametro] = { valor: num(f.valor), cuando, url: f.url };
    }
  }
  return { lecturas, laboratorio };
}

export async function obtener() {
  const [a, b] = await Promise.all(['mapocho.csv', 'mediciones.csv'].map(async (n) => {
    const r = await fetch(`${BASE}/${n}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`${n}: ${r.status}`);
    return r.text();
  }));
  return resumir(a, b);
}
