// Une contenido/*.json con src/ y deja el sitio listo en public/. Sin dependencias.
import { PUNTOS_DGA } from './lib/rio.js';
import { cp, readFile, writeFile, mkdir, copyFile, rm } from 'node:fs/promises';

const REPO_API = 'ignatrick00/rescataelmapocho';
const json = async (n) => JSON.parse(await readFile(`contenido/${n}.json`, 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const link = (nombre, url) => {
  if (!/^https:\/\//.test(url)) throw new Error(`Fuente sin https: ${nombre}`);
  return `<a href="${esc(url)}">${esc(nombre)}</a>`;
};

const [rio, hitos, mapa, sma, siss] = await Promise.all(['rio', 'hitos', 'mapa', 'sma', 'siss'].map(json));
const repo = `https://github.com/${REPO_API}`;

// Solo fuentes primarias: Estado, tribunales, universidades y declaraciones de la propia empresa.
// La prensa sirve para encontrar el documento, no para citarla.
const OFICIALES = ['gob.cl', 'minsal.cl', 'sernageomin.cl', 'bcn.cl', 'tribunalambiental.cl', 'gobiernosantiago.cl', 'lobarnechea.cl', 'uchile.cl', 'uc.cl', 'usach.cl', 'chile.angloamerican.com'];
for (const h of hitos) {
  const { hostname } = new URL(h.url);
  if (!OFICIALES.some((d) => hostname === d || hostname.endsWith(`.${d}`))) throw new Error(`"${h.fecha}" cita ${hostname}, que no es una fuente oficial`);
}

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
  e.medido = Boolean(e.dga || e.sma);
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

const valores = {
  REPO: repo,
  REPO_API,
  INSTRUCCION: esc((await readFile('contenido/instruccion-ia.txt', 'utf8')).trim()),
  MAPA: svg,
  ESTACIONES: rio.map((e) => `<li><button type="button" class="${e.medido ? 'medido' : ''}" aria-pressed="false">${esc(e.nombre)}${e.medido ? '' : '<span class="chico"> sin datos</span>'}</button></li>`).join(''),
  PANELES: rio.map((e) => `<article class="panel"><h3>${esc(e.nombre)}</h3><p class="chico">${esc(e.lugar)}</p><p>${esc(e.texto)}</p>${
    e.medido
      ? `<div class="muestras">${e.siss ? `<div data-siss="${esc(JSON.stringify(siss))}"></div>` : ''}${e.dga ? `<div data-dga="${esc(e.dga)}"><p>No pudimos cargar los análisis de la DGA. <a href="https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/">Ver los informes</a>.</p></div>` : ''}${e.sma ? `<div data-sma="${esc(JSON.stringify(sma[e.sma]))}"></div>` : ''}</div>`
      : `<p>Aún no cargamos mediciones de este tramo. <a href="${repo}/issues/new?template=dato.yml">¿Conoces una? Súbela con su fuente</a>.</p>`
  }</article>`).join(''),
  HITOS: hitos.map((h) => `<li><b>${esc(h.fecha)}</b><p>${esc(h.texto)} <span class="chico">${link(h.fuente, h.url)}</span></p></li>`).join(''),
};
const llenar = (t) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in valores)) throw new Error(`Falta el valor ${k}`);
  return valores[k];
});

await rm('public', { recursive: true, force: true });
await mkdir('public');
for (const f of ['index.html', 'app.js']) await writeFile(`public/${f}`, llenar(await readFile(`src/${f}`, 'utf8')));
await cp('src/fotos', 'public/fotos', { recursive: true });
await copyFile('contenido/respaldo.json', 'public/respaldo.json');
for (const f of ['estilos.css', 'icono.svg']) await copyFile(`src/${f}`, `public/${f}`);
console.log(`Listo: ${rio.length} puntos del río, ${hitos.length} hitos.`);
