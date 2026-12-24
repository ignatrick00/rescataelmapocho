const REPO = '{{REPO_API}}';

const $ = (q) => document.querySelector(q);
const fmt = (n, d = 1) => n.toLocaleString('es-CL', { maximumFractionDigits: d });
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fecha(t, conHora = true) {
  const [d, h] = t.split(' ');
  const [, m, dia] = d.split('-').map(Number);
  return `${dia} ${MESES[m - 1]}${conHora && h ? `, ${h}` : ''}`;
}

// Las horas de las fuentes son de Chile. En verano, 3 horas menos que UTC.
const ms = (t) => Date.parse(`${t.replace(' ', 'T')}${t.length > 10 ? '' : 'T12:00'}:00-03:00`);
function hace(t) {
  const min = Math.max(0, (Date.now() - ms(t)) / 6e4);
  if (t.length <= 10) {
    const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
    const d = Math.round((Date.parse(hoy) - Date.parse(t)) / 864e5);
    return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`;
  }
  if (min < 60) return 'hace menos de una hora';
  const h = Math.round(min / 60);
  if (h < 48) return h === 1 ? 'hace una hora' : `hace ${h} horas`;
  return `hace ${Math.round(h / 24)} días`;
}

// Mapas. Usan Leaflet; si no carga, quedan el dibujo del río y las fichas.
const geo = JSON.parse($('#geo').textContent);
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
function tablero(raiz, lugares, { alCrear, icono, inicio }) {
  const botones = [...raiz.querySelectorAll('.estaciones button')];
  const paneles = [...raiz.querySelectorAll('.panel')];
  const caja = raiz.querySelector('.lienzo');
  let mapa, marcas = [], actual = 0;
  raiz.querySelector('.paneles').setAttribute('aria-live', 'polite');
  function pintar() {
    marcas.forEach((m, n) => {
      const { html, clase } = icono(lugares[n], n);
      m.setIcon(L.divIcon({ html, className: `marca-mapa ${clase}${n === actual ? ' elegida' : ''}`, iconSize: null }));
      m.setZIndexOffset(n === actual ? 1000 : 0);
    });
  }
  function elegir(i, mover = true) {
    actual = i;
    botones.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
    paneles.forEach((p, n) => { p.hidden = n !== i; });
    pintar();
    // En el celular, la fila de nombres se desliza hasta el elegido.
    const fila = raiz.querySelector('.estaciones'), b = botones[i];
    fila.scrollTo({ left: b.offsetLeft - fila.offsetLeft - 20 });
    if (mapa && mover) mapa.flyTo(lugares[i].en, Math.max(mapa.getZoom(), 12), { animate: !quieto, duration: 1.2 });
  }
  function crearMapa() {
    if (!window.L) return;
    caja.replaceChildren();
    mapa = L.map(caja, { minZoom: 9, maxZoom: 14, zoomSnap: .25, scrollWheelZoom: false, maxBounds: L.latLngBounds(trazado).pad(.6) });
    mapa.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
    mapa.fitBounds(L.latLngBounds(inicio ?? [...trazado, geo.mina]), { padding: [36, 36] });
    // La rueda acerca el mapa solo después de tocarlo, para no trabar la página.
    mapa.on('click dragstart', () => mapa.scrollWheelZoom.enable());
    caja.addEventListener('mouseleave', () => mapa.scrollWheelZoom.disable());
    const trazo = (p, className, weight) => L.polyline(p, { className, weight, interactive: false }).addTo(mapa);
    trazo(trazado, 'cauce-borde', 9);
    trazo(trazado, 'cauce', 5);
    alCrear?.(trazo);
    trazo(trazado, 'corriente', 2);
    L.marker(geo.mina, { icon: L.divIcon({ html: '<i></i><b>Mina Los Bronces</b>', className: 'marca-mina', iconSize: null }), interactive: false, keyboard: false }).addTo(mapa);
    marcas = lugares.map((l, n) => L.marker(l.en, { title: l.nombre, icon: L.divIcon({ iconSize: null }) }).addTo(mapa).on('click', () => { parar(); elegir(n, false); }));
    pintar();
    new IntersectionObserver(([e]) => caja.classList.toggle('visible', e.isIntersecting)).observe(caja);
  }
  // Recorrido: baja por el río, punto por punto, hasta que alguien toque algo.
  const recorrer = raiz.querySelector('.recorrer');
  let reloj = 0;
  function parar() {
    clearTimeout(reloj); reloj = 0;
    if (recorrer) recorrer.textContent = 'Recorrer el río';
  }
  function avanzar(i) {
    elegir(i);
    reloj = i + 1 < lugares.length ? setTimeout(() => avanzar(i + 1), 4000) : setTimeout(parar, 4000);
  }
  recorrer?.addEventListener('click', () => {
    if (reloj) return parar();
    recorrer.textContent = 'Detener';
    avanzar(0);
  });
  caja.addEventListener('pointerdown', () => { if (reloj) parar(); });
  botones.forEach((b, i) => b.addEventListener('click', () => { parar(); elegir(i); }));
  // El mapa se crea al acercarse, para no pedir imágenes que nadie va a ver.
  new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return;
    o.disconnect(); crearMapa();
    if (mapa && recorrer) recorrer.hidden = false;
  }, { rootMargin: '400px' }).observe(caja);
  return { elegir, pintar };
}

// Mapa del río: un color según cuántas veces se supera el máximo para riego.
const cifra = (v) => fmt(v, v < 1.1 ? 2 : v < 10 ? 1 : 0);
const trazado = [...geo.sanFrancisco, ...geo.rio];
let halo, tramo;
let capa = 'cobre', metales = {}, phVisto = null, tVisto = '', ultimoDato;
const LEYENDA = {
  metal: [['tox', 'Sobre el máximo para riego: late más rápido mientras más se pasa'], ['n0', 'Bajo el máximo'], ['viejo', 'Muestra anterior al derrame'], ['sin', 'Sin datos']],
  ph: [['n0', 'pH dentro de la norma'], ['n2', 'pH fuera de la norma'], ['sin', 'No se mide en vivo']],
  vida: [['investigacion', 'En investigación'], ['reporte', 'Reporte sin confirmar'], ['monitoreo', 'Monitoreo en curso']],
};
function leyenda(raiz, id) {
  raiz.querySelector('.leyenda').replaceChildren(...LEYENDA[id].map(([clase, texto]) => {
    const s = crear('span', texto);
    s.prepend(crear('i', '', clase));
    return s;
  }));
}
// La muestra más nueva de ese metal, de cualquiera de las fuentes.
function ultima(e, metal) {
  return [...e.muestras, metales[e.dga]].filter((m) => m?.[metal]).sort((a, b) => (a.fecha < b.fecha ? 1 : -1))[0];
}
const DERRAME = '2026-11-25';
const pasado = (e, metal) => {
  const m = ultima(e, metal);
  return m && m.fecha >= DERRAME && !m[metal].bajo ? m[metal].valor / geo.toxicos[metal].max : 0;
};
// El río se tiñe solo entre dos puntos vecinos que, tras el derrame, dieron sobre el máximo.
const lugarEnRio = geo.estaciones.map(({ en }) => trazado.reduce((m, [a, b], i) => {
  const d = Math.hypot(a - en[0], b - en[1]);
  return d < m.d ? { d, i } : m;
}, { d: Infinity }).i);
function tenir() {
  if (!tramo) return;
  const partes = capa === 'ph' ? [] : geo.estaciones.slice(1).flatMap((e, i) => (
    pasado(geo.estaciones[i], capa) > 1 && pasado(e, capa) > 1 ? [trazado.slice(lugarEnRio[i], lugarEnRio[i + 1] + 1)] : []));
  halo.setLatLngs(partes); tramo.setLatLngs(partes);
}
// En cada botón, lo peor que se midió de ese metal.
function pintarCapas() {
  capas.forEach((b) => {
    const id = b.dataset.capa;
    if (id === 'ph') { b.querySelector('b').textContent = phVisto === null ? '' : fmt(phVisto, 2); return; }
    const peor = Math.max(...geo.estaciones.map((e) => pasado(e, id)));
    const medido = geo.estaciones.some((e) => ultima(e, id)?.fecha >= DERRAME);
    b.querySelector('b').textContent = peor > 1 ? `${cifra(peor)}×` : medido ? 'bajo' : 'sin datos';
    b.classList.toggle('alto', peor > 1);
  });
  tenir();
}
function iconoRio(e) {
  const nombre = `<b>${e.nombre}</b>`;
  if (capa === 'ph') {
    if (e.nombre !== 'Los Almendros' || phVisto === null) return { html: `<span></span>${nombre}`, clase: 'sin' };
    return { html: `<span>${fmt(phVisto, 2)}</span>${nombre}<em>${fecha(tVisto)}</em>`, clase: `${tVisto === ultimoDato ? 'vivo-ya ' : ''}${phVisto < 6.5 || phVisto > 8.5 ? 'n2' : 'n0'}` };
  }
  const m = ultima(e, capa);
  if (!m) return { html: `<span></span>${nombre}`, clase: 'sin' };
  const veces = m[capa].valor / geo.toxicos[capa].max;
  const nivel = m.fecha < DERRAME ? 'viejo' : m[capa].bajo || veces <= 1 ? 'n0' : `tox ${veces <= 5 ? 'n1' : veces <= 20 ? 'n2' : 'n3'}`;
  return { html: `<span>${m[capa].bajo ? '&lt;' : ''}${cifra(veces)}×</span>${nombre}<em>${fecha(m.fecha, false)}</em>`, clase: nivel };
}
const mapaRio = tablero($('#tablero-rio'), geo.estaciones, {
  // Parte en el tramo que recibió las descargas, de San Francisco a Santiago Centro.
  inicio: geo.estaciones.slice(0, 6).map((e) => e.en),
  icono: iconoRio,
  alCrear: (trazo) => {
    trazo([...geo.sanFrancisco, ...geo.rio.slice(0, geo.corte + 1)], 'cauce-medido', 8);
    halo = trazo([], 'halo', 22);
    tramo = trazo([], 'tramo', 8);
    tenir();
  },
});
const capas = [...document.querySelectorAll('.capas button')];
function verCapa(id) {
  if (capa === id && $('#tablero-rio').dataset.capa) return;
  capa = id;
  $('#tablero-rio').dataset.capa = id;
  document.querySelectorAll('#tablero-rio [data-capa]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.capa === id));
  leyenda($('#tablero-rio'), id === 'ph' ? 'ph' : 'metal');
  if (id !== 'ph') $('#tablero-rio .leyenda').append(crear('strong', `Máximo de ${geo.toxicos[id].nombre.toLowerCase()} para riego: ${fmt(geo.toxicos[id].max, 3)} mg/L. No es el límite para beber.`));
  tenir();
  mapaRio.pintar();
}
$('#tablero-rio').addEventListener('click', (e) => {
  const id = e.target.closest('button[data-capa]')?.dataset.capa;
  if (!id) return;
  verCapa(id);
  if (id === 'ph') mapaRio.elegir(1);
});

// Mapa de flora y fauna.
const mapaVida = tablero($('#tablero-vida'), geo.lugares, {
  icono: (l) => ({ html: `<span>${l.foto ? `<img src="/fotos/especies/${l.foto}.webp" alt="">` : ''}</span><b>${l.nombre}</b>`, clase: `foto ${l.tipo}` }),
});

// Cada muestra lista todos sus metales. Al tocar uno, el mapa cambia a ese.
function bloque(titulo, muestra, textoLink) {
  const caja = crear('div', '', 'muestra');
  caja.append(crear('h4', titulo));
  const lista = crear('div', '', 'mediciones');
  for (const [id, t] of Object.entries(geo.toxicos)) {
    const m = muestra[id];
    if (!m) continue;
    const veces = m.valor / t.max;
    const alto = !m.bajo && veces > 1;
    const b = crear('button', '', alto ? 'alto' : '');
    b.type = 'button';
    b.dataset.capa = id;
    b.setAttribute('aria-pressed', id === capa);
    b.append(crear('span', t.nombre), crear('b', `${m.bajo ? '< ' : ''}${fmt(m.valor, 4)} mg/L`));
    const juicio = crear('span', alto ? `${cifra(veces)}×` : 'Bajo');
    juicio.append(crear('i', ' el máximo'));
    b.append(juicio);
    lista.append(b);
  }
  const pie = crear('p', `Muestra del ${fecha(muestra.fecha)}, ${hace(muestra.fecha)}. `, 'chico');
  if (muestra.fecha < '2026-11-25') pie.prepend(crear('strong', 'Anterior al derrame. '));
  const a = crear('a', textoLink);
  a.href = muestra.url;
  pie.append(a);
  caja.append(lista, pie);
  return caja;
}
function pintarMetales(nuevos) {
  metales = nuevos ?? metales;
  mapaRio.pintar();
  pintarCapas();
  document.querySelectorAll('[data-dga]').forEach((caja) => {
    const m = metales?.[caja.dataset.dga];
    if (!m) return;
    caja.dataset.fecha = m.fecha;
    caja.replaceChildren(bloque('Laboratorio de la DGA', m, `Informe ${m.informe}`));
  });
  // La muestra más nueva va primero: es la que se ve en el mapa.
  document.querySelectorAll('.muestras').forEach((caja) => {
    caja.append(...[...caja.children].sort((a, b) => ((a.dataset.fecha ?? '') < (b.dataset.fecha ?? '') ? 1 : -1)));
  });
}
function pintarSISS(caja) {
    const sanEnrique = JSON.parse(caja.dataset.siss);
    caja.dataset.fecha = sanEnrique.fecha;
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
const rio = $('#tablero-rio');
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
let ponerLecturas;
function iniciarTiempo(datos) {
  if (ponerLecturas) return ponerLecturas(datos);
  let L, ultimo, xs, cursor;
  const y = (ph) => 94 - ((Math.min(9, Math.max(4, ph)) - 4) / 5) * 88;
  const NS = 'http://www.w3.org/2000/svg';
  const g = $('#grafico');
  const pieza = (tag, at) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(at)) el.setAttribute(k, v);
    g.append(el);
    return el;
  };
  function dibujar(nuevas) {
  L = nuevas;
  ultimo = L.length - 1;
  const t0 = ms(L[0][0]);
  const rango = ms(L[ultimo][0]) - t0;
  xs = L.map((l) => ((ms(l[0]) - t0) / rango) * 1000);
  g.replaceChildren();
  pieza('rect', { x: 0, width: 1000, y: y(8.5), height: y(6.5) - y(8.5), class: 'norma' });
  // Una línea por tramo continuo: los vacíos de datos quedan en blanco.
  let d = '';
  L.forEach((l, i) => { d += `${i && ms(l[0]) - ms(L[i - 1][0]) < 3 * 36e5 ? 'L' : 'M'}${xs[i].toFixed(1)} ${y(l[1]).toFixed(1)}`; });
  pieza('path', { d, class: 'curva' });
  cursor = pieza('line', { y1: 0, y2: 100, class: 'cursor' });
  $('#desde').textContent = fecha(L[0][0], false);
  $('#hasta').textContent = fecha(L[ultimo][0], false);
  }
  dibujar(datos);

  // El control recorre el tiempo, no el número de fila, para calzar con el gráfico.
  function cercana(x) {
    let a = 0, b = ultimo;
    while (a < b) { const m = (a + b) >> 1; if (xs[m] < x) a = m + 1; else b = m; }
    return a && x - xs[a - 1] < xs[a] - x ? a - 1 : a;
  }
  function mostrar(x) {
    const i = cercana(x);
    const [t, ph, q, ce, tu] = L[i];
    $('#cuando').textContent = `${i === ultimo ? 'Última medición disponible: ' : ''}${fecha(t)}`;
    $('#ph').textContent = fmt(ph, 2);
    $('#juicio').textContent = juicio(ph);
    $('#caudal').textContent = q === null ? 'Sin dato' : `${fmt(q)} m³/s`;
    $('#sales').textContent = ce === null ? 'Sin dato' : `${fmt(ce, 0)} µS/cm`;
    $('#turbiedad').textContent = tu === null ? 'Sin dato' : `${fmt(tu, 0)} NTU`;
    rio.style.setProperty('--agua', color(ph));
    if (tVisto !== t) { phVisto = ph; tVisto = t; $('.capas [data-capa=ph] b').textContent = fmt(ph, 2); if (capa === 'ph') mapaRio.pintar(); }
    $('.ph').classList.toggle('fuera', ph < 6.5 || ph > 8.5);
    cursor.setAttribute('x1', x); cursor.setAttribute('x2', x);
    pista.setAttribute('aria-valuetext', `${fecha(t)}, pH ${fmt(ph, 2)}, ${juicio(ph).toLowerCase()}`);
  }
  pista.max = 1000;
  pista.step = 'any';
  pista.value = 1000;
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
  play.addEventListener('click', () => { if (marco) return parar(); verCapa('ph'); correr(); });
  pista.addEventListener('input', () => { parar(); verCapa('ph'); mostrar(Number(pista.value)); });
  pista.addEventListener('keydown', (e) => {
    const salto = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 48, PageDown: -48 }[e.key];
    if (!salto) return;
    e.preventDefault(); parar();
    const i = Math.min(ultimo, Math.max(0, cercana(Number(pista.value)) + salto));
    pista.value = xs[i]; mostrar(xs[i]);
  });
  $('#ahora').addEventListener('click', () => { parar(); pista.value = 1000; mostrar(1000); });
  [play, pista, $('#ahora')].forEach((el) => { el.disabled = false; });
  // Si llegan lecturas nuevas mientras alguien mira otra fecha, no se le mueve el control.
  ponerLecturas = (nuevas) => {
    if (marco || nuevas.at(-1)[0] <= L[ultimo][0]) return;
    const t = L[cercana(Number(pista.value))][0];
    const alFinal = Number(pista.value) >= 999;
    dibujar(nuevas);
    pista.value = alFinal ? 1000 : xs[Math.max(0, L.findIndex((l) => l[0] >= t))];
    mostrar(Number(pista.value));
  };
}
async function pedir(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}
async function cargarRio() {
  // El número cambia cuando cambia el formato, para no recibir una copia vieja guardada.
  let datos = await pedir('/api/rio?v=2').catch(() => ({}));
  if (!datos.lecturas || !datos.metales) {
    // Lo que falte se completa con la copia guardada, que muestra su propia fecha.
    const copia = await pedir('/respaldo.json').catch(() => ({}));
    datos = { lecturas: datos.lecturas ?? copia.lecturas, metales: datos.metales ?? copia.metales };
  }
  if (datos.lecturas) { ultimoDato = datos.lecturas.at(-1)[0]; iniciarTiempo(datos.lecturas); latir(); }
  else $('#cuando').textContent = $('#pulso').textContent = 'No pudimos cargar las mediciones. Prueba de nuevo en unos minutos.';
  pintarMetales(datos.metales);
}
// Qué tan reciente es el dato. El punto late solo si la estación midió hace menos de 12 horas.
function latir() {
  document.querySelectorAll('time[datetime]').forEach((t) => {
    t.dataset.fecha ??= t.textContent;
    t.textContent = `${t.dataset.fecha}, ${hace(t.dateTime)}`;
  });
  if (!ultimoDato) return;
  $('#pulso').textContent = `Última medición de la estación: ${hace(ultimoDato)}. Buscamos datos nuevos cada 10 minutos.`;
  $('#pulso').classList.toggle('late', Date.now() - ms(ultimoDato) < 12 * 36e5);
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
document.querySelectorAll('[data-siss]').forEach(pintarSISS);
document.querySelectorAll('[data-sma]').forEach((caja) => {
  const m = JSON.parse(caja.dataset.sma);
  caja.dataset.fecha = m.fecha;
  caja.replaceChildren(bloque('Reporte de Anglo American a la SMA', m, 'Descargar el original (zip)'));
});
cargarIdeas();
cargarCambios();
contarVisita();
leyenda($('#tablero-vida'), 'vida');
verCapa('cobre');
mapaRio.elegir(1, false);
mapaVida.elegir(2, false);
latir();
cargarRio();
setInterval(() => { if (!document.hidden) cargarRio(); }, 6e5);
setInterval(latir, 6e4);
