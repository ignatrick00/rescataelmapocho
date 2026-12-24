// Une contenido/*.json con src/ y deja el sitio listo en public/. Sin dependencias.
import { cruzar } from './lib/comunas.js';
import { PUNTOS_DGA, TOXICOS, fechaISO } from './lib/rio.js';
import { cp, readFile, writeFile, mkdir, copyFile, rm } from 'node:fs/promises';

const REPO_API = 'ignatrick00/rescataelmapocho';
const json = async (n) => JSON.parse(await readFile(`contenido/${n}.json`, 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const link = (nombre, url) => {
  if (!/^https:\/\//.test(url)) throw new Error(`Fuente sin https: ${nombre}`);
  return `<a href="${esc(url)}">${esc(nombre)}</a>`;
};

const [rio, hitos, mapa, sma, siss, vida, otras, tramos, fauna, registros, canales, avisos, trazados, frutas, zonas, limites] = await Promise.all(['rio', 'hitos', 'mapa', 'sma', 'siss', 'vida', 'otras', 'tramos', 'fauna', 'registros', 'canales', 'avisos', 'trazados', 'frutas', 'zonas', 'comunas'].map(json));
const repo = `https://github.com/${REPO_API}`;

// Solo fuentes primarias: Estado, tribunales, universidades y declaraciones de la propia empresa.
// La prensa sirve para encontrar el documento, no para citarla.
const OFICIALES = ['gob.cl', 'minsal.cl', 'sernageomin.cl', 'bcn.cl', 'tribunalambiental.cl', 'gobiernosantiago.cl', 'lobarnechea.cl', 'uchile.cl', 'uc.cl', 'usach.cl', 'chile.angloamerican.com'];
const citas = [
  ...otras.map((o) => [`${o.quien}, ${o.lugar}`, o.url]),
  ...canales.map((c) => [`Canal ${c.nombre}`, c.url]),
  ...hitos.map((h) => [h.fecha, h.url]),
  ['Frutas y verduras', frutas.boletin],
  ...[...vida.reportes, ...vida.monitoreos].map((x) => [x.fecha ?? x.quien, x.fuente.url]),
  ...[...vida.especies, ...vida.lugares].flatMap((e) => e.fuentes.map((f) => [e.nombre, f.url])),
];
for (const [que, url] of citas) {
  const { hostname } = new URL(url);
  if (!OFICIALES.some((d) => hostname === d || hostname.endsWith(`.${d}`))) throw new Error(`"${que}" cita ${hostname}, que no es una fuente oficial`);
}
const ESTADOS = { 'sin-resultados': 'Sin resultados aún', 'en-monitoreo': 'En monitoreo', 'sin-efecto': 'Sin efecto detectado', afectada: 'Afectada' };
for (const e of vida.especies) if (!ESTADOS[e.estado]) throw new Error(`${e.nombre}: estado desconocido "${e.estado}"`);

const TIPOS = { investigacion: 'Muertes en investigación', reporte: 'Muertes sin confirmar', monitoreo: 'Monitoreo en curso', registro: 'Visto antes del derrame' };
const GRUPOS = { aves: 'Aves', peces: 'Peces', anfibios: 'Ranas y sapos', mamiferos: 'Mamíferos', fondo: 'Vida del fondo', plantas: 'Plantas' };
for (const e of vida.especies) if (!GRUPOS[e.grupo]) throw new Error(`${e.nombre}: grupo desconocido "${e.grupo}"`);
for (const l of vida.lugares) for (const [k, x] of Object.entries(l.grupos)) if (!GRUPOS[k] || !TIPOS[x.tipo]) throw new Error(`${l.nombre}: revisa el grupo "${k}"`);
// Sectores con muertes reportadas o en investigación. "cantidad" solo se llena con una cifra oficial.
for (const e of fauna) if (!GRUPOS[e.grupo]) throw new Error(`${e.nombre}: grupo desconocido "${e.grupo}"`);
for (const l of vida.lugares) if (!tramos.some((t) => t.nombre === l.nombre)) throw new Error(`tramos.json: falta ${l.nombre}`);
// Lo que se había visto en cada tramo antes del derrame, del más al menos registrado.
const vistosEn = (nombre) => Object.entries(registros.tramos[nombre] ?? {}).map(([n, x]) => {
  const e = fauna.find((f) => f.nombre === n);
  if (!e) throw new Error(`registros.json: ${n} no está en fauna.json. Corre npm run registros`);
  return { ...e, ...x };
});
const totales = {};
for (const t of Object.values(registros.tramos)) for (const [n, x] of Object.entries(t)) totales[n] = (totales[n] ?? 0) + x.veces;
const suma = (o) => o.reduce((s, x) => s + x.veces, 0);
// La foto de cada tramo es la de su especie más característica: la que más destaca ahí frente al resto del río.
const usadas = new Set();
function caracteristica(vistos) {
  const n = suma(vistos);
  const orden = vistos.filter((e) => e.foto && e.grupo !== 'plantas' && e.veces >= Math.min(3, vistos[0].veces)).sort((a, b) => b.veces / n / totales[b.nombre] - a.veces / n / totales[a.nombre]);
  const e = orden.find((x) => !usadas.has(x.nombre)) ?? orden[0];
  if (e) usadas.add(e.nombre);
  return e?.foto.archivo;
}
// Un lugar del mapa junta las novedades oficiales (vida.json) con los registros anteriores al derrame.
const lugares = tramos.map((t) => {
  const l = vida.lugares.find((x) => x.nombre === t.nombre);
  const vistos = vistosEn(t.nombre);
  if (!l && !vistos.length) throw new Error(`${t.nombre}: no tiene información`);
  const grupos = { ...l?.grupos };
  for (const { grupo } of vistos) grupos[grupo] ??= { tipo: 'registro', texto: `No encontramos reportes oficiales sobre ${GRUPOS[grupo].toLowerCase()} en este tramo desde el derrame.`, especies: [], foto: vistos.find((e) => e.grupo === grupo && e.foto)?.foto.archivo };
  return { tipo: 'registro', texto: 'No encontramos reportes oficiales de animales afectados en este tramo desde el derrame.', especies: [], fuentes: [], foto: l ? undefined : caracteristica(vistos), ...l, lugar: l?.lugar ?? t.lugar, lat: l?.lat ?? t.lat, lon: l?.lon ?? t.lon, nombre: t.nombre, comunas: t.comunas, vistos, grupos };
});
const muertes = lugares.flatMap((l) => Object.entries(l.grupos).filter(([, x]) => ['investigacion', 'reporte'].includes(x.tipo)).map(([k, x]) => ({ l, k, x })));
function resumen(k) {
  if (k === 'todos') return `${lugares.length} tramos`;
  const m = muertes.filter((x) => x.k === k);
  if (m.length) return m.some((x) => x.x.tipo === 'investigacion') ? 'En investigación' : 'Sin confirmar';
  return vida.lugares.some((l) => l.grupos[k]?.tipo === 'monitoreo') ? 'En monitoreo' : 'Sin reportes';
}
const ICONOS = {
  todos: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 18c5-5 9-5 14 0s9 5 14 0M10 30c5-5 9-5 14 0s9 5 14 0" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>',
  fondo: '<svg viewBox="0 0 48 48" aria-hidden="true" fill="currentColor"><circle cx="17" cy="19" r="6"/><circle cx="32" cy="16" r="3.5"/><circle cx="29" cy="31" r="7.5"/><circle cx="15" cy="33" r="3"/></svg>',
};
const fotos = (nombres) => (nombres.length ? `<ul class="vistas">${nombres.map((n) => vida.especies.find((e) => e.nombre === n)).map((e) => `<li><img src="/fotos/especies/${esc(e.foto.archivo)}.webp" width="720" height="480" loading="lazy" alt="">${esc(e.nombre)}</li>`).join('')}</ul>` : '');
for (const l of vida.lugares) {
  if (!TIPOS[l.tipo]) throw new Error(`${l.nombre}: tipo desconocido "${l.tipo}"`);
  if (!Number.isFinite(l.lat) || !Number.isFinite(l.lon)) throw new Error(`${l.nombre}: falta la ubicación`);
  l.fotos = l.especies.map((n) => vida.especies.find((e) => e.nombre === n) ?? (() => { throw new Error(`${l.nombre}: no existe la especie ${n}`); })());
}
siss.fecha = fechaISO(siss.cuando);
for (const o of otras) if (!rio.some((e) => e.nombre === o.estacion)) throw new Error(`otras.json: no existe el punto ${o.estacion}`);
// Todas las mediciones cargadas a mano de un punto. Las de la DGA llegan solas, en el navegador.
const muestras = (e) => [
  e.sma && { quien: 'Anglo American', tipo: 'empresa', ...sma[e.sma] },
  e.siss && { quien: 'SISS', tipo: 'estado', nota: 'Para volver a sacar agua potable de aquí, el manganeso debe bajar de 0,6 mg/L.', ...siss },
  ...otras.filter((o) => o.estacion === e.nombre).map(({ estacion, ...o }) => ({ tipo: 'local', ...o })),
].filter(Boolean);

// Ubica cada punto sobre el trazado del río
const aXY = ({ lat, lon }) => [((lon - mapa.oeste) / (mapa.este - mapa.oeste)) * mapa.ancho, ((mapa.norte - lat) / (mapa.norte - mapa.sur)) * mapa.alto];
const cerca = ([x, y]) => mapa.mapocho.reduce((m, [a, b], i) => { const d = Math.hypot(a - x, b - y); return d < m.d ? { d, i } : m; }, { d: Infinity }).i;
const linea = (p) => 'M' + p.map((q) => q.join(' ')).join('L');
for (const e of rio) {
  if (!Number.isFinite(e.lat) || !Number.isFinite(e.lon)) throw new Error(`${e.nombre}: falta la ubicación`);
  const xy = aXY(e);
  e.xy = e.nombre === 'Río San Francisco' ? xy : mapa.mapocho[cerca(xy)];
}
for (const e of rio) {
  if (e.dga && !PUNTOS_DGA[e.dga]) throw new Error(`${e.nombre}: no existe el punto DGA ${e.dga}`);
  if (e.sma && !sma[e.sma]) throw new Error(`${e.nombre}: falta en sma.json`);
  e.medido = Boolean(e.dga || e.sma || otras.some((o) => o.estacion === e.nombre));
}
const corte = cerca(rio.find((e) => e.nombre === 'San Enrique').xy);
const etiquetas = { 'Los Almendros': [22, 44, 'middle'], Vitacura: [-14, -24, 'end'], Providencia: [16, 40, 'start'], 'Santiago Centro': [-8, 48, 'middle'], Pudahuel: [-26, 10, 'end'], Maipú: [26, 10, 'start'], 'El Monte': [28, 12, 'start'] };
const mina = aXY({ lat: -33.148, lon: -70.283 });
const texto = (x, y, t, ancla = 'middle', clase = '') => `<text x="${x.toFixed(0)}" y="${y.toFixed(0)}" text-anchor="${ancla}" class="${clase}">${esc(t)}</text>`;
const svg = `<svg viewBox="0 0 ${mapa.ancho} ${mapa.alto}" role="img" aria-label="Mapa del río Mapocho, desde la cordillera hasta el río Maipo">
<g class="afluentes"><path d="${mapa.molina}"/><path d="${mapa.yerbaLoca}"/><path d="${mapa.maipo}"/></g>
<path class="rio-cauce" pathLength="1" d="${linea(mapa.mapocho)}"/>
<g class="rio-medido"><path class="borde" d="${mapa.sanFrancisco}"/><path class="borde" d="${linea(mapa.mapocho.slice(0, corte + 1))}"/><path d="${mapa.sanFrancisco}"/><path d="${linea(mapa.mapocho.slice(0, corte + 1))}"/></g>
<rect class="mina" x="${(mina[0] - 11).toFixed(0)}" y="${(mina[1] - 11).toFixed(0)}" width="22" height="22" transform="rotate(45 ${mina[0].toFixed(0)} ${mina[1].toFixed(0)})"/>
${texto(mina[0] - 28, mina[1] + 10, 'Mina Los Bronces', 'end')}
${texto(560, 640, 'Río Maipo', 'middle', 'tenue')}
${rio.map((e) => { const [x, y] = e.xy; const t = etiquetas[e.nombre]; return `<g class="marca-rio${e.medido ? ' medido' : ''}${['Vitacura', 'Providencia', 'Pudahuel', 'Maipú'].includes(e.nombre) ? ' menor' : ''}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10"/>${t ? texto(x + t[0], y + t[1], e.corto, t[2]) : ''}</g>`; }).join('')}
</svg>`;

// Lo que necesitan los mapas interactivos: trazados en latitud y longitud, y los puntos.
const aGeo = ([x, y]) => [+(mapa.norte - (y / mapa.alto) * (mapa.norte - mapa.sur)).toFixed(5), +(mapa.oeste + (x / mapa.ancho) * (mapa.este - mapa.oeste)).toFixed(5)];
const puntos = (d) => d.slice(1).split('L').map((p) => aGeo(p.split(' ').map(Number)));
const geo = {
  toxicos: TOXICOS,
  mina: [-33.148, -70.283],
  rio: mapa.mapocho.map(aGeo),
  corte,
  canales,
  sanFrancisco: puntos(mapa.sanFrancisco),
  maipo: trazados.maipo,
  estaciones: rio.map((e) => ({ nombre: e.nombre, en: aGeo(e.xy), dga: e.dga, muestras: muestras(e) })),
  lugares: lugares.map((l) => ({ nombre: l.nombre, en: [l.lat, l.lon], tipo: l.tipo, grupos: Object.fromEntries(Object.entries({ todos: l, ...l.grupos }).map(([k, x]) => [k, { tipo: x.tipo, foto: vida.especies.find((e) => e.nombre === x.especies[0])?.foto.archivo ?? x.foto }])) })),
};
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function viven(vistos) {
  if (!vistos.length) return '';
  // Primero una especie de cada grupo, para que las aves no tapen al resto.
  const primeras = Object.keys(GRUPOS).map((g) => vistos.find((e) => e.grupo === g && e.foto)).filter(Boolean);
  const orden = [...new Set([...primeras, ...vistos.filter((e) => e.foto), ...vistos])];
  return `<div class="viven"><h4>Visto aquí antes del derrame</h4><ul>${orden.map((e, i) => `<li data-de="${e.grupo}"${i > 5 ? ' class="resto"' : ''}>${e.foto ? `<img src="/fotos/especies/${esc(e.foto.archivo)}.webp" width="56" height="56" loading="lazy" alt="">` : '<i></i>'}<span><b>${esc(e.nombre)}</b>${e.veces === 1 ? '1 registro' : `${e.veces.toLocaleString('es-CL')} registros`}, ${e.veces === 1 ? 'en' : 'último en'} ${MES[e.ultima.slice(5, 7) - 1]} ${e.ultima.slice(0, 4)}</span></li>`).join('')}</ul>${orden.length > 6 ? `<button type="button" class="ver-mas" aria-expanded="false">Ver las ${orden.length} especies</button>` : ''}</div>`;
}
// "23 dic 2026" → etiqueta de tiempo, que el navegador completa con "hace 2 días".
const cuando = (f) => `<time datetime="${fechaISO(f)}">${esc(f)}</time>`;

const valores = {
  GEO: JSON.stringify(geo).replace(/</g, '\\u003c'),
  TOXICOS: Object.entries(TOXICOS).map(([k, t]) => `<button type="button" data-capa="${k}" aria-pressed="false"><i></i>${t.nombre} <b></b></button>`).join(''),
  LUGARES: lugares.map((l) => `<li><button type="button" class="medido" aria-pressed="false">${esc(l.nombre)}</button></li>`).join(''),
  GRUPOS: Object.entries({ todos: 'Todo', ...GRUPOS }).map(([k, nombre]) => {
    const foto = [...vida.especies, ...fauna].find((e) => e.grupo === k && e.foto)?.foto.archivo;
    return `<button type="button" data-grupo="${k}" aria-pressed="${k === 'todos'}">${foto ? `<img src="/fotos/especies/${foto}.webp" width="72" height="48" alt="">` : ICONOS[k]}<span>${nombre}</span><b>${resumen(k)}</b></button>`;
  }).join(''),
  FICHAS: lugares.map((l) => {
    const bloque = (k, x) => `<div data-grupo="${k}"><p class="estado ${x.tipo}">${TIPOS[x.tipo]}</p><p>${esc(x.texto)}</p>${fotos(x.especies)}</div>`;
    const faltan = Object.keys(GRUPOS).filter((k) => !l.grupos[k]);
    return `<article class="panel"><h3>${esc(l.nombre)}</h3>${l.lugar === l.nombre ? '' : `<p class="chico">${esc(l.lugar)}</p>`}${bloque('todos', l)}${Object.entries(l.grupos).map(([k, x]) => bloque(k, x)).join('')}${faltan.map((k) => `<div data-grupo="${k}"><p>No encontramos información oficial de ${GRUPOS[k].toLowerCase()} en este tramo.</p></div>`).join('')}${l.fecha ? `<p class="chico">${cuando(l.fecha)}. ${l.fuentes.map((f) => link(f.nombre, f.url)).join(', ')}</p>` : ''}${viven(l.vistos)}</article>`;
  }).join(''),
  MORTALIDAD: muertes.map(({ l, k, x }) => `<li data-grupo="${k}"><button type="button" data-lugar="${lugares.indexOf(l)}"><b>${esc(l.nombre)}</b><span>${GRUPOS[k]}</span><span class="estado ${x.tipo}">${TIPOS[x.tipo]}</span><span>${x.cantidad ?? 'Cantidad no publicada'}</span></button></li>`).join('')
    + Object.keys(GRUPOS).filter((k) => !muertes.some((m) => m.k === k)).map((k) => `<li data-grupo="${k}" class="nada">${GRUPOS[k]}: no encontramos reportes oficiales de muertes.</li>`).join(''),
  COMUNAS: lugares.flatMap((l, n) => l.comunas.map((c) => [c, n])).sort(([a], [b]) => a.localeCompare(b, 'es')).map(([c, n]) => `<option value="${n}">${esc(c)}</option>`).join(''),
  TOTAL_REGISTROS: suma(Object.values(totales).map((veces) => ({ veces }))).toLocaleString('es-CL'),
  TOTAL_ESPECIES: String(Object.keys(totales).length),
  ORIGEN: registros.origen.map((o) => `${link(o.nombre, o.url)} (${o.registros.toLocaleString('es-CL')})`).join(', '),
  CREDITOS: fauna.filter((e) => e.foto?.autor).map((e) => `${esc(e.nombre)}: ${link(e.foto.autor, e.foto.url)}, ${link(e.foto.licencia, e.foto.licenciaUrl)}`).join('; '),
  AVISOS: avisos.map((a) => `<li><h4>${esc(a.que)}</h4><p class="chico">${esc(a.quien)}</p>${a.nota ? `<p>${esc(a.nota)}</p>` : ''}<p class="contactos">${a.enlaces.map(([t, u]) => `<a href="${esc(u)}">${esc(t)}</a>`).join('')}</p></li>`).join(''),
  NOVEDAD: cuando(vida.reportes.map((x) => x.fecha).sort((a, z) => (fechaISO(a) < fechaISO(z) ? 1 : -1))[0]),
  REPO: repo,
  REPO_API,
  INSTRUCCION: esc((await readFile('contenido/instruccion-ia.txt', 'utf8')).trim()),
  MAPA: svg,
  ESTACIONES: rio.map((e) => `<li><button type="button" class="${e.medido ? 'medido' : ''}" aria-pressed="false">${esc(e.nombre)}</button></li>`).join(''),
  PANELES: rio.map((e) => `<article class="panel"><h3>${esc(e.nombre)}</h3><p class="chico">${esc(e.lugar)}. ${esc(e.texto)}</p><div class="ficha"></div></article>`).join(''),
  REPORTES: vida.reportes.map((x) => `<li><b>${cuando(x.fecha)}</b><p>${esc(x.texto)} <span class="chico">${link(x.fuente.nombre, x.fuente.url)}</span></p></li>`).join(''),
  ESPECIES: vida.especies.map((e) => `<li data-grupo="${e.grupo}"><img src="/fotos/especies/${esc(e.foto.archivo)}.webp" width="720" height="480" loading="lazy" alt="${esc(e.nombre)}"><p class="credito-foto">Foto: ${link(e.foto.autor, e.foto.url)}, ${link(e.foto.licencia, e.foto.licenciaUrl)}, recortada</p><div><p class="estado ${esc(e.estado)}">${ESTADOS[e.estado]}</p><h4>${esc(e.nombre)}</h4><p class="chico"><i>${esc(e.cientifico)}</i>${e.conservacion ? `. Conservación: ${esc(e.conservacion.toLowerCase())}` : ''}</p><p>${esc(e.texto)}</p><p class="chico">${e.fuentes.map((f) => link(f.nombre, f.url)).join(', ')}</p></div></li>`).join(''),
  MONITOREOS: vida.monitoreos.map((m) => `<li><h4>${esc(m.quien)}</h4><p>${esc(m.que)}</p><p class="chico"><strong>Resultados: ${esc(m.resultado.toLowerCase())}.</strong> ${link(m.fuente.nombre, m.fuente.url)}</p></li>`).join(''),
  HITOS: hitos.map((h) => `<li><b>${esc(h.fecha)}</b><p>${esc(h.texto)} <span class="chico">${link(h.fuente, h.url)}</span></p></li>`).join(''),
};
// Cada canal medido, con su nombre en la red de la CNR. Si cambia un nombre allá, la construcción avisa.
const EN_CNR = {
  'las mercedes': ['las mercedes'], 'esperanza alto': ['esperanza alto'], 'esperanza bajo': ['esperanza bajo'], bombilla: ['bombilla'],
  'tuc castillo y santa cruz': ['tuc castillo y santa cruz', 'castillo', 'santa cruz'], chinihue: ['chiñihue'], manresa: ['las manresas'],
  'san josé': ['san jose dos'], 'lo aguirre': ['lo aguirre'], paico: ['el paico'], 'san miguel': ['san miguel'], romero: ['romero'], mallarauco: ['mallarauco'],
};
for (const n of Object.values(EN_CNR).flat()) if (!trazados.canales.some((c) => c.nombre === n)) throw new Error(`trazados.json: falta el canal ${n}`);
const nombreCanal = (n) => n.replace(/^d /, 'derivado ').replace(/^sd /, 'subderivado ').replace(/^tuc /, 'tramo común ').replace(/(^|\s)(?!(?:de|del|y|la|las|los|el)\s)(\S)/g, (_, a, b) => a + b.toUpperCase()).replace(/^./, (c) => c.toUpperCase());
const red = trazados.canales.map((c) => ({ nombre: nombreCanal(c.nombre), mide: Object.keys(EN_CNR).find((k) => EN_CNR[k].includes(c.nombre)), trazo: c.trazo }));
const comunas = cruzar(limites, { rio: geo.rio, estaciones: geo.estaciones, canales: red });
const opciones = (rio) => comunas.filter((c) => Boolean(c.rio) === rio).map((c) => `<option>${c.nombre}</option>`).join('');
valores.LIMITES = `<optgroup label="Por donde pasa el Mapocho">${opciones(true)}</optgroup><optgroup label="Otras de la región">${opciones(false)}</optgroup>`;
const llenar = (t) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in valores)) throw new Error(`Falta el valor ${k}`);
  return valores[k];
});

await rm('public', { recursive: true, force: true });
await mkdir('public');
for (const f of ['index.html', 'app.js']) await writeFile(`public/${f}`, llenar(await readFile(`src/${f}`, 'utf8')));
await cp('src/fotos', 'public/fotos', { recursive: true });
await cp('src/leaflet', 'public/leaflet', { recursive: true });
await copyFile('contenido/respaldo.json', 'public/respaldo.json');
await writeFile('public/canales.json', JSON.stringify(red));
await writeFile('public/frutas.json', JSON.stringify(frutas));
await writeFile('public/comunas.json', JSON.stringify(comunas));
await writeFile('public/zonas.json', JSON.stringify(zonas));
for (const f of ['estilos.css', 'icono.svg', 'icono-180.png', 'favicon.ico', 'logo.svg', 'logo-completo.svg', 'bandera.svg']) await copyFile(`src/${f}`, `public/${f}`);
// Los mismos datos, para abrir en una planilla.
const csv = (filas) => `\ufeff${filas.map((f) => f.map((x) => (/[",\n]/.test(x ?? '') ? `"${String(x).replace(/"/g, '""')}"` : x ?? '')).join(',')).join('\n')}\n`;
await mkdir('public/datos');
await writeFile('public/datos/fauna.csv', csv([['tramo', 'comunas', 'especie', 'nombre_cientifico', 'grupo', 'registros', 'ultimo_registro'],
  ...lugares.flatMap((l) => l.vistos.map((e) => [l.nombre, l.comunas.join('; '), e.nombre, e.cientifico, GRUPOS[e.grupo], e.veces, e.ultima]))]));
await writeFile('public/datos/agua.csv', csv([['punto', 'latitud', 'longitud', 'fecha', 'quien_midio', 'metal', 'bajo_el_limite_de_deteccion', 'mg_por_litro', 'maximo_para_riego', 'fuente'],
  ...rio.flatMap((e) => muestras(e).flatMap((m) => Object.keys(TOXICOS).filter((k) => m[k]).map((k) => [e.nombre, e.lat, e.lon, m.fecha, m.quien, TOXICOS[k].nombre, m[k].bajo ? 'sí' : 'no', m[k].valor, TOXICOS[k].max, m.url]))),
  ...canales.flatMap((c) => Object.keys(TOXICOS).filter((k) => c[k]).map((k) => [`Canal ${c.nombre}`, '', '', c.fecha, c.quien, TOXICOS[k].nombre, c[k].bajo ? 'sí' : 'no', c[k].valor, TOXICOS[k].max, c.url]))]));
console.log(`Listo: ${rio.length} puntos del río, ${hitos.length} hitos.`);
