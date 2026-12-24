const REPO = '{{REPO_API}}';

const $ = (q) => document.querySelector(q);
const fmt = (n, d = 1) => n.toLocaleString('es-CL', { maximumFractionDigits: d });
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fecha(t, conHora = true) {
  const [d, h] = t.split(' ');
  const [, m, dia] = d.split('-').map(Number);
  return `${dia} ${MESES[m - 1]}${conHora && h ? `, ${h}` : ''}`;
}

// Puntos del río
const botones = [...document.querySelectorAll('.estaciones button')];
const paneles = [...document.querySelectorAll('.panel')];
const marcas = [...document.querySelectorAll('.marca-rio')];
function elegir(i) {
  botones.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
  paneles.forEach((p, n) => { p.hidden = n !== i; });
  marcas.forEach((m, n) => m.classList.toggle('elegida', n === i));
}
botones.forEach((b, i) => b.addEventListener('click', () => elegir(i)));
$('.paneles').setAttribute('aria-live', 'polite');
elegir(1);

// Metales: límite de 0,2 mg/L para riego, NCh 1333
function bloque(titulo, muestra, textoLink) {
  const caja = crear('div', '', 'muestra');
  caja.append(crear('h4', titulo));
  const lista = crear('div', '', 'mediciones');
  for (const [nombre, m] of [['Cobre', muestra.cobre], ['Manganeso', muestra.manganeso]]) {
    if (!m) continue;
    const veces = m.valor / 0.2;
    const alto = !m.bajo && veces > 1;
    const dl = crear('dl', '', alto ? 'alto' : '');
    dl.append(
      crear('dt', nombre),
      crear('dd', `${m.bajo ? 'Menos de ' : ''}${fmt(m.valor, 3)} mg/L`),
      crear('dd', alto ? `${fmt(veces, veces < 10 ? 1 : 0)} veces el máximo para riego` : 'Bajo el máximo para riego'),
    );
    lista.append(dl);
  }
  const pie = crear('p', `Muestra del ${fecha(muestra.fecha)}. `, 'chico');
  if (muestra.fecha < '2026-11-25') pie.prepend(crear('strong', 'Anterior al derrame. '));
  const a = crear('a', textoLink);
  a.href = muestra.url;
  pie.append(a);
  caja.append(lista, pie);
  return caja;
}
function pintarMetales(metales, sanEnrique) {
  document.querySelectorAll('[data-dga]').forEach((caja) => {
    const m = metales?.[caja.dataset.dga];
    if (m) caja.replaceChildren(bloque('Laboratorio de la DGA', m, `Informe ${m.informe}`));
  });
  const caja = document.querySelector('[data-siss]');
  if (caja && sanEnrique) {
    const v = sanEnrique.manganeso.valor;
    const p = crear('p', `Manganeso: ${fmt(v, 3)} mg/L el ${sanEnrique.cuando}. `);
    p.append(crear('strong', v > 0.6 ? 'Sobre el límite de 0,6 mg/L para volver a captar agua potable. ' : 'Bajo el límite de 0,6 mg/L para captar agua potable. '));
    const a = crear('a', 'Reporte Mapocho');
    a.href = sanEnrique.url;
    p.append(a);
    const d = crear('div', '', 'muestra');
    d.append(crear('h4', 'Dato oficial más reciente (SISS)'), p);
    caja.replaceChildren(d);
  }
}

// Línea de tiempo. La interacción sigue el patrón "Time Slider" de open-ui (ref. 1490070453).
const pista = $('#tiempo');
const rio = $('.rio-medido');
function color(ph) {
  // Azul claro dentro de la norma (6,5 o más), rojo cuando se acidifica.
  const x = Math.min(1, Math.max(0, (6.5 - ph) / 1.2));
  const mezcla = [[79, 163, 255], [213, 43, 30]];
  return `rgb(${mezcla[0].map((v, i) => Math.round(v + (mezcla[1][i] - v) * x)).join(' ')})`;
}
function juicio(ph) {
  if (ph < 5) return 'Muy ácida';
  if (ph < 6.5) return 'Más ácida que la norma';
  if (ph > 8.5) return 'Más alcalina que la norma';
  return 'Dentro de la norma';
}
function iniciarTiempo(L) {
  const ultimo = L.length - 1;
  const ms = (t) => Date.parse(`${t.replace(' ', 'T')}:00Z`);
  const t0 = ms(L[0][0]);
  const rango = ms(L[ultimo][0]) - t0;
  const xs = L.map((l) => ((ms(l[0]) - t0) / rango) * 1000);
  const y = (ph) => 94 - ((Math.min(9, Math.max(4, ph)) - 4) / 5) * 88;
  const NS = 'http://www.w3.org/2000/svg';
  const g = $('#grafico');
  const pieza = (tag, at) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(at)) el.setAttribute(k, v);
    g.append(el);
    return el;
  };
  pieza('rect', { x: 0, width: 1000, y: y(8.5), height: y(6.5) - y(8.5), class: 'norma' });
  // Una línea por tramo continuo: los vacíos de datos quedan en blanco.
  let d = '';
  L.forEach((l, i) => { d += `${i && ms(l[0]) - ms(L[i - 1][0]) < 3 * 36e5 ? 'L' : 'M'}${xs[i].toFixed(1)} ${y(l[1]).toFixed(1)}`; });
  pieza('path', { d, class: 'curva' });
  const cursor = pieza('line', { y1: 0, y2: 100, class: 'cursor' });

  // El control recorre el tiempo, no el número de fila, para calzar con el gráfico.
  function cercana(x) {
    let a = 0, b = ultimo;
    while (a < b) { const m = (a + b) >> 1; if (xs[m] < x) a = m + 1; else b = m; }
    return a && x - xs[a - 1] < xs[a] - x ? a - 1 : a;
  }
  function mostrar(x) {
    const i = cercana(x);
    const [t, ph, q, ce, tu] = L[i];
    $('#cuando').textContent = `${i === ultimo ? 'Última medición disponible: ' : ''}${fecha(t)}, en Los Almendros`;
    $('#ph').textContent = fmt(ph, 2);
    $('#juicio').textContent = juicio(ph);
    $('#caudal').textContent = q === null ? 'Sin dato' : `${fmt(q)} m³/s`;
    $('#sales').textContent = ce === null ? 'Sin dato' : `${fmt(ce, 0)} µS/cm`;
    $('#turbiedad').textContent = tu === null ? 'Sin dato' : `${fmt(tu, 0)} NTU`;
    rio.style.setProperty('--agua', color(ph));
    $('.ph').classList.toggle('fuera', ph < 6.5 || ph > 8.5);
    cursor.setAttribute('x1', x); cursor.setAttribute('x2', x);
    pista.setAttribute('aria-valuetext', `${fecha(t)}, pH ${fmt(ph, 2)}, ${juicio(ph).toLowerCase()}`);
  }
  pista.max = 1000;
  pista.step = 'any';
  pista.value = 1000;
  $('#desde').textContent = fecha(L[0][0], false);
  $('#hasta').textContent = fecha(L[ultimo][0], false);
  mostrar(1000);

  const play = $('#play');
  let marco = 0;
  function parar() { cancelAnimationFrame(marco); marco = 0; play.textContent = 'Reproducir'; }
  function correr() {
    let x = Number(pista.value) >= 999 ? 0 : Number(pista.value);
    let antes = performance.now();
    play.textContent = 'Pausar';
    const paso = (ahora) => {
      x = Math.min(1000, x + (ahora - antes) / 12);
      antes = ahora;
      pista.value = x; mostrar(x);
      if (x < 1000) marco = requestAnimationFrame(paso); else parar();
    };
    marco = requestAnimationFrame(paso);
  }
  play.addEventListener('click', () => (marco ? parar() : correr()));
  pista.addEventListener('input', () => { parar(); mostrar(Number(pista.value)); });
  pista.addEventListener('keydown', (e) => {
    const salto = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 48, PageDown: -48 }[e.key];
    if (!salto) return;
    e.preventDefault(); parar();
    const i = Math.min(ultimo, Math.max(0, cercana(Number(pista.value)) + salto));
    pista.value = xs[i]; mostrar(xs[i]);
  });
  $('#ahora').addEventListener('click', () => { parar(); pista.value = 1000; mostrar(1000); });
  [play, pista, $('#ahora')].forEach((el) => { el.disabled = false; });
}
async function pedir(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}
async function cargarRio() {
  let datos = await pedir('/api/rio').catch(() => ({}));
  if (!datos.lecturas || !datos.metales || !datos.sanEnrique) {
    // Lo que falte se completa con la copia guardada, que muestra su propia fecha.
    const copia = await pedir('/respaldo.json').catch(() => ({}));
    datos = { lecturas: datos.lecturas ?? copia.lecturas, metales: datos.metales ?? copia.metales, sanEnrique: datos.sanEnrique ?? copia.sanEnrique };
  }
  if (datos.lecturas) iniciarTiempo(datos.lecturas);
  else $('#cuando').textContent = 'No pudimos cargar las mediciones. Prueba de nuevo en unos minutos.';
  pintarMetales(datos.metales, datos.sanEnrique);
}

// Ideas publicadas en GitHub. Las marcadas "por-revisar" no se muestran aquí.
const lista = document.querySelector('#lista-ideas');
function crear(tag, texto, clase) {
  const el = document.createElement(tag);
  if (texto) el.textContent = texto;
  if (clase) el.className = clase;
  return el;
}
function tarjeta(idea) {
  const a = crear('a', '', 'idea');
  a.href = idea.html_url;
  const votos = idea.reactions?.['+1'] ?? 0;
  const v = crear('span', `👍 ${votos}`, 'votos');
  v.setAttribute('aria-label', `${votos} ${votos === 1 ? 'voto' : 'votos'}`);
  const cuerpo = crear('div');
  const n = idea.comments;
  cuerpo.append(
    crear('h3', idea.title),
    crear('p', `${n === 0 ? 'Sin comentarios todavía' : n === 1 ? '1 comentario' : `${n} comentarios`}. Leer y votar en GitHub`, 'chico'),
  );
  a.append(v, cuerpo);
  return a;
}
async function cargarIdeas() {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/issues?labels=idea&state=open&per_page=100`);
    if (!r.ok) throw new Error(r.status);
    const ideas = (await r.json())
      .filter((i) => !i.pull_request && !i.labels.some((l) => l.name === 'por-revisar'))
      .sort((a, b) => (b.reactions?.['+1'] ?? 0) - (a.reactions?.['+1'] ?? 0));
    lista.replaceChildren(...(ideas.length
      ? ideas.slice(0, 12).map(tarjeta)
      : [crear('p', 'Todavía no hay ideas publicadas. Propón la primera más abajo.')]));
  } catch {
    lista.replaceChildren(crear('p', 'No pudimos cargar las ideas desde GitHub. Puedes verlas directamente en el enlace de abajo.'));
  }
}
document.querySelectorAll('[data-sma]').forEach((caja) => {
  caja.replaceChildren(bloque('Reporte de Anglo American a la SMA', JSON.parse(caja.dataset.sma), 'Descargar el original (zip)'));
});
cargarIdeas();
cargarRio();
