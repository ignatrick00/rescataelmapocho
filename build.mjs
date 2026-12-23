// Une contenido/*.json con src/ y deja el sitio listo en public/. Sin dependencias.
import { readFile, writeFile, mkdir, copyFile, rm } from 'node:fs/promises';

const REPO_API = 'ignatrick00/rescataelmapocho';
const json = async (n) => JSON.parse(await readFile(`contenido/${n}.json`, 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const link = (nombre, url) => {
  if (!/^https:\/\//.test(url)) throw new Error(`Fuente sin https: ${nombre}`);
  return `<a href="${esc(url)}">${esc(nombre)}</a>`;
};
const pesos = (n) => '$' + n.toLocaleString('es-CL');

const [rio, hitos, fin] = await Promise.all(['rio', 'hitos', 'finanzas'].map(json));
const repo = `https://github.com/${REPO_API}`;

for (const e of rio) {
  if (!['medido', 'sin-datos'].includes(e.estado)) throw new Error(`Estado inválido en ${e.nombre}`);
  if (e.estado === 'medido' && !(e.mediciones?.length && e.fuentes?.length)) throw new Error(`${e.nombre}: una medición necesita valores y fuente`);
}

const valores = {
  REPO: repo,
  REPO_API,
  ESTACIONES: rio.map((e) => `<li><button type="button" class="${e.estado}" aria-pressed="false"><span>${esc(e.nombre)}</span></button></li>`).join(''),
  PANELES: rio.map((e) => `<article class="panel"><h3>${esc(e.nombre)}</h3><p class="chico" style="margin-top:0">${esc(e.lugar)}</p><p>${esc(e.texto)}</p>${
    e.estado === 'medido'
      ? `<div class="mediciones">${e.mediciones.map((m) => `<dl><dt>${esc(m.que)}</dt><dd>${esc(m.valor)}</dd><dd>${esc(m.referencia)}</dd></dl>`).join('')}</div><p class="chico">${esc(e.nota)} Fuente: ${e.fuentes.map((f) => link(f.nombre, f.url)).join('; ')}.</p>`
      : `<p>Aún no cargamos mediciones de este tramo. <a href="${repo}/issues/new?template=dato.yml">¿Conoces una? Súbela con su fuente</a>.</p>`
  }</article>`).join(''),
  HITOS: hitos.map((h) => `<li><b>${esc(h.fecha)}</b><p>${esc(h.texto)} <span class="chico">${link(h.fuente, h.url)}</span></p></li>`).join(''),
  RECIBIDO: pesos(fin.recibido),
  GASTADO: pesos(fin.gastado),
  FINANZAS_FECHA: esc(fin.actualizado),
  PASOS: fin.pasos.map((p) => `<li class="${p.listo ? 'listo' : ''}">${esc(p.texto)}${p.listo ? ' (listo)' : ''}</li>`).join(''),
};
const llenar = (t) => t.replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in valores)) throw new Error(`Falta el valor ${k}`);
  return valores[k];
});

await rm('public', { recursive: true, force: true });
await mkdir('public');
for (const f of ['index.html', 'app.js']) await writeFile(`public/${f}`, llenar(await readFile(`src/${f}`, 'utf8')));
for (const f of ['estilos.css', 'icono.svg']) await copyFile(`src/${f}`, `public/${f}`);
console.log(`Listo: ${rio.length} puntos del río, ${hitos.length} hitos.`);
