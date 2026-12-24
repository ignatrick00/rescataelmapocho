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
function pintarMetales(metales) {
  document.querySelectorAll('[data-dga]').forEach((caja) => {
    const m = metales?.[caja.dataset.dga];
    if (m) caja.replaceChildren(bloque('Laboratorio de la DGA', m, `Informe ${m.informe}`));
  });
}
function pintarSISS(caja) {
    const sanEnrique = JSON.parse(caja.dataset.siss);
    const v = sanEnrique.manganeso.valor;
    const p = crear('p', `Manganeso: ${fmt(v, 3)} mg/L el ${sanEnrique.cuando}. `);
    p.append(crear('strong', v > 0.6 ? 'Sobre el límite de 0,6 mg/L para volver a captar agua potable. ' : 'Bajo el límite de 0,6 mg/L para captar agua potable. '));
    const a = crear('a', 'Reporte Mapocho');
    a.href = sanEnrique.url;
    p.append(a);
    const d = crear('div', '', 'muestra');
    d.append(crear('h4', 'SISS, bocatoma de agua potable'), p);
    caja.replaceChildren(d);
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
  if (!datos.lecturas || !datos.metales) {
    // Lo que falte se completa con la copia guardada, que muestra su propia fecha.
    const copia = await pedir('/respaldo.json').catch(() => ({}));
    datos = { lecturas: datos.lecturas ?? copia.lecturas, metales: datos.metales ?? copia.metales };
  }
  if (datos.lecturas) iniciarTiempo(datos.lecturas);
  else $('#cuando').textContent = 'No pudimos cargar las mediciones. Prueba de nuevo en unos minutos.';
  pintarMetales(datos.metales);
}

// Soluciones publicadas en GitHub. Las marcadas "por-revisar" no se muestran aquí.
const lista = document.querySelector('#lista-ideas');
function crear(tag, texto, clase) {
  const el = document.createElement(tag);
  if (texto) el.textContent = texto;
  if (clase) el.className = clase;
  return el;
}
const ESTADOS = [['lista', 'Lista'], ['en-marcha', 'En marcha'], ['en-estudio', 'En estudio']];
const tiene = (idea, etiqueta) => idea.labels.some((l) => l.name === etiqueta);
const votos = (idea) => idea.reactions?.['+1'] ?? 0;
function estado(idea) {
  if (idea.state === 'closed') return ESTADOS[0];
  return ESTADOS.find(([id]) => tiene(idea, id)) ?? ['propuesta', 'Propuesta'];
}
// El primer párrafo, sin el formato de GitHub.
function resumen(texto) {
  const p = (texto ?? '').split(/\r?\n\s*\r?\n/).map((x) => x.trim()).find((x) => x && !/^(#|!|<|_No response_)/.test(x)) ?? '';
  const limpio = p.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`>]/g, '').replace(/\s+/g, ' ');
  return limpio.length > 260 ? `${limpio.slice(0, 260).replace(/\s\S*$/, '')}…` : limpio;
}
function tarjeta(idea) {
  const [id, nombre] = estado(idea);
  const art = crear('article', '', 'idea');
  const h = crear('h3');
  const a = crear('a', idea.title);
  a.href = idea.html_url;
  h.append(a);
  const v = votos(idea), n = idea.comments;
  art.append(
    crear('p', nombre, `estado ${id}`),
    h,
    crear('p', resumen(idea.body)),
    crear('p', `👍 ${v} ${v === 1 ? 'voto' : 'votos'}, ${n} ${n === 1 ? 'comentario' : 'comentarios'}. Propuesta por ${idea.user.login}.`, 'chico'),
  );
  return art;
}
async function deGitHub(ruta) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${ruta}`);
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
const cuantos = (l) => (l.length === 100 ? '100 o más' : fmt(l.length));
async function cargarIdeas() {
  try {
    const ideas = (await deGitHub('issues?labels=idea&state=all&per_page=100'))
      .filter((i) => !i.pull_request && !tiene(i, 'por-revisar') && (i.state === 'open' || (i.state_reason === 'completed' && tiene(i, 'lista'))))
      .sort((a, b) => votos(b) - votos(a) || a.number - b.number);
    $('#n-ideas').textContent = cuantos(ideas);
    lista.replaceChildren(...(ideas.length
      ? ideas.slice(0, 12).map(tarjeta)
      : [crear('p', 'Todavía no hay soluciones publicadas. Propón la primera más abajo.')]));
  } catch {
    lista.replaceChildren(crear('p', 'No pudimos cargar las soluciones desde GitHub. Puedes verlas directamente en el enlace de abajo.'));
  }
}
async function cargarCambios() {
  try {
    const cambios = (await deGitHub('commits?per_page=100')).filter((c) => c.parents.length < 2);
    $('#n-cambios').textContent = cuantos(cambios);
    $('#cambios').replaceChildren(...cambios.slice(0, 5).map((c) => {
      const li = crear('li');
      const a = crear('a', c.commit.message.split('\n')[0]);
      a.href = c.html_url;
      const dia = new Date(c.commit.committer.date).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', timeZone: 'America/Santiago' });
      li.append(crear('b', dia), a);
      return li;
    }));
  } catch {
    $('#cambios').replaceChildren(crear('li', 'No pudimos cargar los cambios desde GitHub.'));
  }
}
// Una visita por navegador al día. Solo se guarda la fecha, y en el propio navegador.
async function contarVisita() {
  const hoy = new Date().toLocaleDateString('sv-SE');
  let nueva = true;
  try { nueva = localStorage.getItem('visita') !== hoy; } catch { /* sin almacenamiento */ }
  try {
    const r = await fetch('/api/visitas', { method: nueva ? 'POST' : 'GET' });
    if (!r.ok) return;
    $('#n-visitas').textContent = fmt((await r.json()).total);
    if (nueva) localStorage.setItem('visita', hoy);
  } catch { /* queda el guion */ }
}
// Copiar la instrucción para una IA. Si el navegador no deja, se muestra para copiarla a mano.
$('#copiar').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#instruccion').textContent);
    $('#copiado').textContent = 'Copiada. Pégala en la IA que uses.';
  } catch {
    $('.ia details').open = true;
    $('#copiado').textContent = 'No se pudo copiar. Selecciona el texto de abajo.';
  }
});
// Menú en pantallas chicas. Sin JavaScript, los enlaces quedan a la vista.
const menu = $('.menu');
const cerrarMenu = () => menu.setAttribute('aria-expanded', 'false');
menu.hidden = false;
menu.addEventListener('click', () => menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true'));
$('#nav').addEventListener('click', cerrarMenu);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { cerrarMenu(); menu.focus(); }
});
// El río se dibuja cuando el mapa entra en pantalla.
const mapa = $('.mapa');
if ('IntersectionObserver' in window) {
  mapa.classList.add('espera');
  new IntersectionObserver(([e], o) => {
    if (e.isIntersecting) { mapa.classList.remove('espera'); o.disconnect(); }
  }, { threshold: .25 }).observe(mapa);
}
document.querySelectorAll('[data-siss]').forEach(pintarSISS);
document.querySelectorAll('[data-sma]').forEach((caja) => {
  caja.replaceChildren(bloque('Reporte de Anglo American a la SMA', JSON.parse(caja.dataset.sma), 'Descargar el original (zip)'));
});
cargarIdeas();
cargarCambios();
contarVisita();
cargarRio();
