// Qué parte del río, qué puntos de medición y qué canales le tocan a cada comuna.
// El Mapocho es límite entre varias comunas, así que cuenta también lo que pasa pegado al borde.
const CERCA = 250;
const metros = ([a, b], [c, d]) => Math.hypot((a - c) * 110900, (b - d) * 92800);
export function dentro([y, x], borde) {
  let si = false;
  for (const a of borde) for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    const [[yi, xi], [yj, xj]] = [a[i], a[j]];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) si = !si;
  }
  return si;
}
function alBorde(p, borde) {
  let m = Infinity;
  for (const a of borde) for (let i = 1; i < a.length; i++) {
    const [u, v] = [a[i - 1], a[i]], d = [v[0] - u[0], v[1] - u[1]];
    const t = Math.max(0, Math.min(1, ((p[0] - u[0]) * d[0] + (p[1] - u[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1)));
    m = Math.min(m, metros(p, [u[0] + d[0] * t, u[1] + d[1] * t]));
  }
  return m;
}
export const toca = (p, borde) => dentro(p, borde) || alBorde(p, borde) < CERCA;
// Kilómetros de un trazo que pasan por la comuna o por su límite.
export function largoEn(trazo, borde, prueba = toca) {
  let km = 0;
  for (let i = 1; i < trazo.length; i++) {
    const [a, b] = [trazo[i - 1], trazo[i]];
    if (prueba([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], borde)) km += metros(a, b) / 1000;
  }
  return km;
}
export function cruzar(comunas, { rio, estaciones, canales }) {
  return comunas.map(({ nombre, borde }) => ({
    nombre,
    borde,
    rio: largoEn(rio, borde, dentro) > 1 ? 'dentro' : largoEn(rio, borde) > .8 ? 'limite' : '',
    puntos: estaciones.flatMap((e, i) => (toca(e.en, borde) ? [i] : [])),
    canales: [...new Set(canales.filter((c) => c.trazo.reduce((t, l) => t + largoEn(l, borde, dentro), 0) > .3).map((c) => c.nombre))],
  }));
}

// Nuestra base de productos: lo que dice la etiqueta, ya revisado. Un mismo código puede venir de varias comunas, o de ninguna conocida.
export function revisarProductos(productos, comunas) {
  for (const [codigo, p] of Object.entries(productos)) {
    if (!/^\d{8,14}$/.test(codigo) || !p.nombre?.trim()) throw new Error(`Producto incompleto: ${codigo}`);
    for (const o of p.origenes ?? []) {
      if (!comunas.includes(o.comuna) && o.comuna !== 'Otra región') throw new Error(`Comuna desconocida en ${codigo}: ${o.comuna}`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(o.fecha)) throw new Error(`Falta la fecha de la etiqueta en ${codigo}`);
    }
  }
  return productos;
}

// Qué se puede decir de una verdura según la comuna donde se cosechó. Habla de la zona, nunca del productor ni de la verdura.
// "posible" exige una muestra oficial sobre el máximo para riego en un canal de la comuna, posterior al derrame.
export function zonaDe(comuna, muestras, toxicos, desde) {
  if (!comuna.canales.length) return { nivel: 'sin-canales', sobre: [], medidos: 0 };
  const suyos = new Set(comuna.canales.map((c) => c.toLowerCase()));
  const medidas = muestras.filter((m) => m.fecha >= desde && suyos.has(m.nombre.toLowerCase()));
  const sobre = medidas.filter((m) => Object.entries(toxicos).some(([id, t]) => m[id] && !m[id].bajo && m[id].valor > t.max));
  const nombres = (l) => [...new Set(l.map((m) => m.nombre))];
  return { nivel: sobre.length ? 'posible' : medidas.length ? 'bajo' : 'sin-medir', sobre: nombres(sobre), medidos: nombres(medidas).length, ultima: medidas.map((m) => m.fecha).sort().at(-1) };
}
