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
function tablero(raiz, lugares, { tipo, alTocar, alCrear, alListo, alElegir, icono, encuadre, masAgua }) {
  // El tablero de animales va dentro del mapa del río: cada uno toma solo lo suyo.
  const propios = (q) => [...raiz.querySelectorAll(q)].filter((x) => x.closest('.tablero') === raiz);
  const paneles = propios('.panel');
  const caja = raiz.querySelector('.lienzo');
  let mapa, moverAgua, marcas = [], grupoMarcas, actual = 0, movido = false;
  const propio = tipo === 'vida' ? 'vida' : 'agua';
  raiz.querySelector('.paneles').setAttribute('aria-live', 'polite');
  function pintar() {
    marcas.forEach((m, n) => {
      const { html, clase } = icono(lugares[n], n);
      m.setIcon(L.divIcon({ html, className: `marca-mapa ${tipo} ${clase}${n === actual && modo === propio ? ' elegida' : ''}`, iconSize: null }));
      // Los números del río van siempre encima de las fotos.
      m.setZIndexOffset(tipo === 'vida' ? -800 : n === actual ? 1000 : clase.startsWith('sin') ? -500 : 0);
    });
  }
  function elegir(i, mover = true) {
    actual = i;
    paneles.forEach((p, n) => { p.hidden = n !== i; });
    alElegir?.(i);
    pintar();
    // El punto elegido tiene que quedar a la vista, fuera de la ficha. Si nadie acercó el mapa, ya lo está.
    if (mapa && mover && movido) mapa.panInside(lugares[i].en, { ...margenes(), animate: !quieto });
  }
  function verTodo(animate) {
    movido = false;
    const [puntos, opciones] = encuadre();
    mapa.fitBounds(L.latLngBounds(puntos), { ...opciones, animate });
  }
  function crearMapa() {
    if (!window.L) return;
    caja.replaceChildren();
    mapa = L.map(caja, { minZoom: 8, maxZoom: 14, zoomSnap: .25, scrollWheelZoom: false, zoomControl: false, maxBounds: L.latLngBounds([...trazado, ...geo.maipo]).pad(1.3) });
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
    mapa.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© colaboradores de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(mapa);
    verTodo(false);
    mapa.on('resize', () => encuadrar());
    // La rueda acerca el mapa solo después de tocarlo, para no trabar la página.
    mapa.on('click dragstart', () => mapa.scrollWheelZoom.enable());
    mapa.on('dragstart', () => { movido = true; });
    caja.addEventListener('touchstart', (e) => { if (e.touches.length > 1) movido = true; }, { passive: true });
    caja.addEventListener('wheel', () => { if (mapa.scrollWheelZoom.enabled()) movido = true; }, { passive: true });
    caja.addEventListener('click', (e) => { if (e.target.closest('.leaflet-control-zoom')) movido = true; });
    caja.addEventListener('mouseleave', () => mapa.scrollWheelZoom.disable());
    const trazo = (p, className, weight) => L.polyline(p, { className, weight, interactive: false, smoothFactor: 1.6 }).addTo(mapa);
    const aguas = [...trazado, ...geo.maipo];
    trazo(aguas, 'cauce-borde', 12);
    trazo(aguas, 'cauce', 8);
    alCrear?.(trazo, mapa);
    moverAgua = corriente(mapa, caja, aguas, masAgua);
    L.marker(geo.mina, { icon: L.divIcon({ html: '<i></i><b>Mina Los Bronces</b>', className: 'marca-mina', iconSize: null }), interactive: false, keyboard: false }).addTo(mapa);
    ponerMarcas();
    grupoMarcas.addTo(mapa);
    alListo?.();
    new IntersectionObserver(([e]) => caja.classList.toggle('visible', e.isIntersecting)).observe(caja);
  }
  function ponerMarcas() {
    marcas = lugares.map((l, n) => L.marker(l.en, { title: l.nombre, icon: L.divIcon({ iconSize: null }) }).on('click', () => { parar(); alTocar(); elegir(n, false); }));
    grupoMarcas = L.layerGroup(marcas);
    pintar();
  }
  // Muestra o esconde estos puntos. Los de flora y fauna usan el mismo mapa del río.
  function mostrar(ver) {
    if (!mapa) {
      if (!ver || !mapaL) return;
      mapa = mapaL;
      ponerMarcas();
    }
    if (ver) grupoMarcas.addTo(mapa); else { parar(); grupoMarcas.remove(); }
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
    alTocar();
    recorrer.textContent = 'Detener';
    avanzar(0);
  });
  caja?.addEventListener('pointerdown', () => { if (reloj) parar(); });
  // El mapa se crea al acercarse, para no pedir imágenes que nadie va a ver.
  if (caja) new IntersectionObserver(([e], o) => {
    if (!e.isIntersecting) return;
    o.disconnect(); crearMapa();
    if (mapa && recorrer) recorrer.hidden = false;
  }, { rootMargin: '1200px' }).observe(caja);
  return { elegir, pintar, parar, mostrar, movido: () => movido, actual: () => actual, verTodo: (animate = !quieto) => mapa && verTodo(animate), moverAgua: () => moverAgua?.() };
}
// El agua corre por el río: hilos de luz que bajan en el sentido de la corriente, sobre los colores.
// Parte sola. El botón de pausa, en "Más", la detiene, y se recuerda en este navegador.
// masAgua entrega otros trazos por donde también corre, como los canales.
function corriente(mapa, caja, aguas, masAgua) {
  let corre = true;
  try { corre = localStorage.getItem('pausa') !== 'si'; } catch { /* sin almacenamiento */ }
  const plano = mapa.createPane('flujo');
  plano.style.zIndex = 450;
  plano.style.pointerEvents = 'none';
  const lienzo = L.DomUtil.create('canvas', 'flujo leaflet-zoom-hide', plano), ctx = lienzo.getContext('2d');
  const PASO = 3, MARGEN = .04;
  const agrupar = (l) => { const o = {}; for (const h of l) (o[`${h.grosor} ${h.luz}`] ??= []).push(h); return Object.values(o); };
  let hilos = [], grupos = [], origen, antes = 0;
  // Pasa un trazo a puntos cada 3 píxeles y lo suaviza, para que el agua no salte en las esquinas.
  // Solo guarda lo que está a la vista: así hay la misma agua de lejos que de cerca.
  function caminos(trazo, ancho, alto) {
    const p = trazo.map((x) => mapa.latLngToLayerPoint(x).subtract(origen)), partes = [];
    let fino = [], resto = 0;
    const cerrar = () => { if (fino.length > 3) partes.push(fino); fino = []; resto = 0; };
    for (let i = 1; i < p.length; i++) {
      const [u, v] = [p[i - 1], p[i]];
      if (Math.max(u.x, v.x) < 0 || Math.min(u.x, v.x) > ancho || Math.max(u.y, v.y) < 0 || Math.min(u.y, v.y) > alto) { cerrar(); continue; }
      const largo = v.distanceTo(u);
      for (; resto < largo; resto += PASO) fino.push([u.x + (v.x - u.x) * resto / largo, u.y + (v.y - u.y) * resto / largo]);
      resto -= largo;
    }
    cerrar();
    return partes.map((f) => f.map((_, i) => {
      const v = f.slice(Math.max(0, i - 2), i + 3);
      return [0, 1].map((n) => v.reduce((t, q) => t + q[n], 0) / v.length);
    }));
  }
  function medir() {
    const t = mapa.getSize(), nitidez = Math.min(1.5, devicePixelRatio || 1);
    origen = mapa.containerPointToLayerPoint([-t.x * MARGEN, -t.y * MARGEN]).round();
    L.DomUtil.setPosition(lienzo, origen);
    const [ancho, alto] = [t.x, t.y].map((x) => Math.round(x * (1 + 2 * MARGEN)));
    lienzo.width = ancho * nitidez; lienzo.height = alto * nitidez;
    lienzo.style.width = `${ancho}px`; lienzo.style.height = `${alto}px`;
    ctx.scale(nitidez, nitidez);
    hilos = [{ trazo: aguas, ancho: 4.4, grosor: 1, cada: 5.2 }, ...(masAgua?.() ?? [])].flatMap((r) => caminos(r.trazo, ancho, alto).flatMap((camino) => {
      const n = Math.max(1, Math.round(camino.length / r.cada));
      return Array.from({ length: n }, (_, k) => ({ camino, grosor: r.grosor, d: ((k + Math.random()) / n) * camino.length, lado: (Math.random() - .5) * r.ancho, vel: 20 + Math.random() * 14, cola: 8 + Math.random() * 9, luz: [.6, .8, 1][k % 3] }));
    }));
    grupos = agrupar(hilos).map((grupo) => ({ grupo, grosor: grupo[0].grosor, luz: grupo[0].luz }));
    dibujar();
  }
  function punto({ camino, lado }, d) {
    const i = Math.min(camino.length - 2, Math.max(0, Math.floor(d))), [a, b] = [camino[i], camino[i + 1]], x = d - i;
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    return [a[0] + dx * x - (dy / l) * lado, a[1] + dy * x + (dx / l) * lado];
  }
  function dibujar() {
    ctx.clearRect(0, 0, lienzo.width, lienzo.height);
    ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
    // Se dibujan juntos los trozos del mismo grosor y brillo: es mucho más liviano. Muy de lejos, el agua no se nota.
    for (const { grosor, luz, grupo } of mapa.getZoom() < 7.5 ? [] : grupos) {
      // La cola se desvanece: eso muestra hacia dónde va el agua, aunque esté en pausa.
      for (let k = 0; k < 4; k++) {
        ctx.globalAlpha = luz * [.15, .35, .65, 1][k];
        ctx.lineWidth = (.7 + k * .35) * grosor;
        ctx.beginPath();
        for (const h of grupo) {
          const de = h.d - h.cola * (1 - k / 4), a = h.d - h.cola * (1 - (k + 1) / 4);
          if (de < 0) continue;
          ctx.moveTo(...punto(h, de)); ctx.lineTo(...punto(h, a));
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    frutas.pintarCamiones(ctx, origen);
  }
  medir();
  mapa.on('moveend resize viewreset', medir);
  const pausa = $('#pausa'), pintarPausa = () => { pausa.textContent = corre ? 'Pausar el movimiento' : 'Reanudar el movimiento'; };
  pausa.addEventListener('click', () => { corre = !corre; pintarPausa(); try { localStorage.setItem('pausa', corre ? 'no' : 'si'); } catch { /* sin almacenamiento */ } });
  pintarPausa();
  // Mientras se baja por la página o se mueve el mapa, las animaciones esperan: así responde más rápido.
  let ocupado = 0, moviendo = false, fin = 0;
  const frenar = () => {
    ocupado = performance.now() + 200;
    document.documentElement.classList.add('moviendo');
    clearTimeout(fin);
    fin = setTimeout(() => document.documentElement.classList.remove('moviendo'), 200);
  };
  addEventListener('scroll', frenar, { passive: true });
  mapa.on('movestart zoomstart', () => { moviendo = true; frenar(); });
  mapa.on('move zoom', frenar);
  mapa.on('moveend zoomend', () => { moviendo = false; });
  (function andar(ahora) {
    const t = ahora - antes;
    // Al ritmo de la pantalla, y solo con el mapa a la vista.
    if (corre && !moviendo && ahora > ocupado && caja.classList.contains('visible')) {
      for (const h of hilos) h.d = (h.d + h.vel * Math.min(100, t) / 1000) % h.camino.length;
      frutas.andar(Math.min(100, t) / 1000);
      dibujar();
    }
    antes = ahora;
    requestAnimationFrame(andar);
  })(0);
  return medir;
}

// Un solo mapa con todo. Al tocar algo se abre su ficha: una a la vez, y ninguna mientras no se toque nada.
let modo = '';
const FICHAS = { agua: '#resumen', vida: '#tablero-vida', frutas: '#ficha-fruta', comuna: '#ficha-comuna', lista: '#ficha-lista' };
const ENLACES = { '#tablero-rio': '', '#mapa-frutas': 'frutas', '#tablero-vida': 'vida' };
const figura = $('#tablero-rio .mapa'), carta = $('#carta'), marcoVentana = $('#ventana');
const ventanaGrande = () => modo !== '' && !marcoVentana.classList.contains('chica');
function verModo(m) {
  if (m) achicar(false);
  requestAnimationFrame(marcarAbrir);
  if (m === 'agua') ponerCapa('contaminacion', true);
  if (m !== 'frutas') frutas.volver();
  if (m === modo) return;
  modo = m;
  mapaRio.parar();
  carta.hidden = marcoVentana.hidden = !m;
  marcarAbrir();
  carta.scrollTop = 0;
  carta.parentElement.classList.toggle('con-carta', Boolean(m));
  for (const [k, q] of Object.entries(FICHAS)) $(q).hidden = k !== m;
  verOpciones(false);
  mapaRio.pintar();
  mapaVida.pintar();
  frutas.acomodar();
  mapaL?.closePopup();
  reencuadrar();
}
// La ventana tapa una parte del mapa: el río se acomoda para seguir completo a la vista, si nadie lo ha movido.
function reencuadrar() {
  frutas.acomodar();
  if (mapaL && !marcada && !mapaRio.movido() && !frutas.alejado()) mapaRio.verTodo();
}
function cerrarFicha() {
  if (modo === 'comuna') elegirComuna('');
  else verModo(marcada ? 'comuna' : '');
}
$('#cerrar').addEventListener('click', () => {
  const boton = $(`#abrir [data-abrir=${abierta()}]`);
  cerrarFicha();
  boton?.focus({ preventScroll: true });
});
function verOpciones(ver) {
  $('#opciones').hidden = !ver;
  $('#mas').setAttribute('aria-expanded', ver);
}
// La ventana se puede achicar a una barra, para ver el mapa sin perder lo que estaba abierto.
function achicar(si) {
  if (marcoVentana.classList.contains('chica') === si) return;
  marcoVentana.classList.toggle('chica', si);
  const b = $('#achicar'), texto = si ? 'Agrandar' : 'Minimizar';
  b.textContent = si ? '+' : '–';
  b.title = texto;
  b.setAttribute('aria-label', texto);
  b.setAttribute('aria-expanded', !si);
}
$('#achicar').addEventListener('click', () => { achicar(!marcoVentana.classList.contains('chica')); reencuadrar(); });
$('#mas').addEventListener('click', () => { const ver = $('#opciones').hidden; if (ver) verModo(''); verOpciones(ver); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!$('#opciones').hidden) { verOpciones(false); $('#mas').focus(); } else if (modo) cerrarFicha();
});
figura.addEventListener('pointerdown', () => { if (!angosto()) verOpciones(false); });
// Lo que tapan el título, los botones y la ficha: el río se encuadra en lo que queda libre.
function margenes() {
  if (!angosto()) return { paddingTopLeft: [ventanaGrande() ? 410 : 50, 90], paddingBottomRight: [80, 70] };
  return modo
    ? { paddingTopLeft: [24, 34], paddingBottomRight: [34, marcoVentana.offsetHeight + (ventanaGrande() ? 46 : 100)] }
    : { paddingTopLeft: [24, 44], paddingBottomRight: [34, 84] };
}
function encuadrar() {
  if (!frutas.alejado()) mapaRio.verTodo(false);
}
const alMapa = () => $('#tablero-rio').scrollIntoView({ behavior: quieto ? 'auto' : 'smooth' });
// Los enlaces al mapa abren la ficha que corresponde. Los demás despliegan el tema donde está lo que buscan.
function abrirDesdeEnlace() {
  const m = ENLACES[location.hash];
  if (m !== undefined) {
    verModo(m);
    $('#tablero-rio').scrollIntoView({ behavior: 'auto' });
    return;
  }
  const destino = document.getElementById(location.hash.slice(1));
  if (destino?.tagName === 'DIALOG') { if (!destino.open) destino.showModal(); return; }
  if (!destino?.closest('details')) return;
  for (let d = destino.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
  destino.scrollIntoView({ behavior: 'auto' });
}
addEventListener('hashchange', abrirDesdeEnlace);
document.addEventListener('click', (e) => { if (location.hash && e.target.closest('a')?.getAttribute('href') === location.hash) setTimeout(abrirDesdeEnlace); });

// Mapa del río: un color según cuántas veces se supera el máximo para riego.
const cifra = (v) => fmt(v, v < 1.1 ? 2 : v < 10 ? 1 : 0);
const trazado = [...geo.sanFrancisco, ...geo.rio];
let tramos, mapaL;
let capa = 'cobre', metales = {}, phVisto = null, tVisto = '', ultimoDato;
const EN_MAPA = [['cesto', 'Frutas y verduras que salen de esa zona. Toca una para ver cuáles'], ['via', 'Camino de la que elijas hasta los mercados']];
const LEYENDA = {
  metal: [['n0', 'Bajo el máximo para riego'], ['n1', 'Hasta 5 veces el máximo'], ['n2', 'De 5 a 20 veces'], ['n3', 'Más de 20 veces'], ['gris', 'Sin medir'], ['viejo', 'Muestra anterior al derrame'], ['raya', 'Estimado entre puntos lejanos o con muestras de hace más de dos semanas'], ['can', 'Canal de riego. El punto de color es su última medición y el movimiento muestra hacia dónde va el agua. Las bocatomas de riego se abrieron todas el 25 de diciembre'], ...EN_MAPA],
  ph: [['n0', 'pH dentro de la norma'], ['n3', 'pH fuera de la norma'], ['gris', 'No se mide en vivo'], ...EN_MAPA],
  vida: [['investigacion', 'Muertes en investigación'], ['reporte', 'Muertes sin confirmar'], ['monitoreo', 'Monitoreo en curso'], ['registro', 'Visto antes del derrame'], ['sin', 'Sin información']],
};
function leyenda(caja, id) {
  caja.replaceChildren(...LEYENDA[id].map(([clase, texto]) => {
    const s = crear('span', texto);
    s.prepend(crear('i', '', clase));
    return s;
  }));
}
// Todas las muestras de un punto, de la más nueva a la más antigua.
function todas(e) {
  const d = metales[e.dga];
  const dga = d ? (d.historia ?? [d]).map((m) => ({ ...m, quien: 'DGA', tipo: 'estado' })) : [];
  return [...e.muestras, ...dga].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}
// El día elegido para mirar. Vacío: la última muestra de cada punto.
let dia = '';
const delDia = (e, metal, d) => todas(e).filter((m) => m[metal] && m.fecha.startsWith(d));
// Lo que se ve en el mapa. Si hubo dos muestras el mismo día, la más alta.
const vista = (e, metal) => (dia ? delDia(e, metal, dia).sort((a, b) => b[metal].valor - a[metal].valor)[0] : ultima(e, metal));
const ultima = (e, metal) => todas(e).find((m) => m[metal]);
// Una muestra de hace más de dos semanas no se anima: el río puede haber cambiado.
const reciente = (m) => dia !== '' || Date.now() - ms(m.fecha) < 15 * 864e5;
const DERRAME = '2026-11-25';
const pasado = (e, metal) => {
  const m = vista(e, metal);
  return m && m.fecha >= DERRAME && reciente(m) && !m[metal].bajo ? m[metal].valor / geo.toxicos[metal].max : 0;
};
// Verde bajo el máximo; amarillo, naranjo y rojo mientras más se pasa.
const nivel = (v) => (v <= 1 ? 'n0' : v <= 5 ? 'n1' : v <= 20 ? 'n2' : 'n3');
const COLORES = [[0, [31, 157, 91]], [.15, [31, 157, 91]], [.45, [242, 183, 5]], [1, [240, 122, 26]], [1.5, [213, 43, 30]]];
// Color continuo para el agua entre dos puntos, según el logaritmo de las veces que se pasa.
function tinte(v) {
  const x = Math.max(0, Math.log10(Math.max(v, .01)));
  const i = COLORES.findIndex(([hasta]) => x <= hasta);
  if (i === 0) return `rgb(${COLORES[0][1].join(' ')})`;
  if (i < 0) return `rgb(${COLORES.at(-1)[1].join(' ')})`;
  const [[d, de], [h, a]] = [COLORES[i - 1], COLORES[i]], p = (x - d) / (h - d);
  return `rgb(${de.map((c, n) => Math.round(c + (a[n] - c) * p)).join(' ')})`;
}
// El río se pinta entre dos puntos seguidos medidos después del derrame, pasando de un color al otro.
// Va punteado si entremedio hay puntos sin medir o si una de las muestras es antigua.
const lugarEnRio = geo.estaciones.map(({ en }) => trazado.reduce((m, [a, b], i) => {
  const d = Math.hypot(a - en[0], b - en[1]);
  return d < m.d ? { d, i } : m;
}, { d: Infinity }).i);
function tenir() {
  if (!tramos) return;
  tramos.clearLayers();
  if (capa === 'ph') return;
  const medidos = geo.estaciones
    .map((e, i) => ({ i, m: vista(e, capa) }))
    .filter(({ m }) => m && m.fecha >= DERRAME);
  medidos.slice(1).forEach((b, n) => {
    const a = medidos[n];
    const seguro = b.i === a.i + 1 && reciente(a.m) && reciente(b.m);
    const camino = trazado.slice(lugarEnRio[a.i], lugarEnRio[b.i] + 1);
    const [va, vb] = [a.m, b.m].map((m) => Math.log10(Math.max(.05, veces(m, capa))));
    const trozos = Math.min(14, camino.length - 1);
    for (let k = 0; k < trozos; k++) {
      const [i, j] = [k, k + 1].map((x) => Math.round((x / trozos) * (camino.length - 1)));
      L.polyline(camino.slice(i, j + 1), { className: `tramo${seguro ? '' : ' lejos'}`, color: tinte(10 ** (va + (vb - va) * ((k + .5) / trozos))), weight: 8, interactive: false }).addTo(tramos);
    }
  });
}
// Una frase dice lo peor que se midió de lo elegido, dónde y cuándo.
function pintarFrase() {
  pintarLista();
  const frase = $('#frase');
  $('.escala').hidden = capa === 'ph';
  if (capa === 'ph') {
    frase.textContent = phVisto === null ? 'Cargando la última medición…' : `${fmt(phVisto, 2)} en Los Almendros, el ${fecha(tVisto)}. ${juicio(phVisto)}.`;
    return;
  }
  const medidos = geo.estaciones.map((e) => ({ e, v: pasado(e, capa), m: vista(e, capa) })).filter(({ m }) => m && m.fecha >= DERRAME && reciente(m));
  const peor = medidos.sort((a, b) => b.v - a.v)[0];
  if (!peor) frase.textContent = dia ? `No se midió en el río el ${fecha(dia)}.` : 'Sin mediciones recientes en el río.';
  else if (peor.v <= 1) frase.textContent = `Bajo el máximo para riego en ${dia ? `lo medido el ${fecha(dia)}` : 'las últimas muestras del río'}.`;
  else frase.replaceChildren('Hasta ', crear('strong', `${cifra(peor.v)} veces`), ` el máximo para riego. Lo más alto: ${peor.e.nombre}, ${fecha(peor.m.fecha, false)}.`);
}
// Los números van a un lado y otro del río, para que quepan con el río entero a la vista.
const LADOS = { 'Río San Francisco': 'derecha', 'San Enrique': 'arriba', Providencia: 'arriba', 'Quinta Normal': 'arriba', Pudahuel: 'izquierda', Maipú: 'derecha', Vitacura: 'abajo corrido' };
function iconoRio(e) {
  const { html, clase } = marcaRio(e);
  return { html, clase: `${clase} ${LADOS[e.nombre] ?? 'abajo'}` };
}
function marcaRio(e) {
  const nombre = `<b>${e.nombre}</b>`;
  if (capa === 'ph') {
    if (e.nombre !== 'Los Almendros' || phVisto === null) return { html: `<span></span>${nombre}`, clase: 'sin' };
    return { html: `<span>${fmt(phVisto, 2)}</span><b>${e.nombre}, ${fecha(tVisto)}</b>`, clase: `${tVisto === ultimoDato ? 'vivo-ya ' : ''}${phVisto < 6.5 || phVisto > 8.5 ? 'n3' : 'n0'}` };
  }
  const m = vista(e, capa);
  if (!m) return { html: `<span></span>${nombre}`, clase: 'sin' };
  const v = veces(m, capa);
  const clase = m.fecha < DERRAME ? 'viejo' : `${pasa(m, capa) ? `tox ${nivel(v)}` : 'n0'}${reciente(m) ? '' : ' antigua'}`;
  return { html: `<span>${m[capa].bajo ? '&lt;' : ''}${cifra(v)}×<small>${fecha(m.fecha, false)}</small></span><b>${e.nombre}</b>`, clase };
}
const mapaRio = tablero($('#tablero-rio'), geo.estaciones, {
  tipo: 'rio',
  alTocar: () => verModo('agua'),
  alListo: () => {
    mapaVida.mostrar(true);
    frutas.mostrar(true);
    frutas.cargar();
  },
  icono: iconoRio,
  encuadre: () => encuadreRio(),
  // Los canales vienen dibujados aguas abajo en la red de la CNR.
  masAgua: () => (mapaL?.hasLayer(capaCanales) ? redVisible().flatMap((c) => c.trazo.map((trazo) => (c.mide ? { trazo, ancho: 1.8, grosor: .8, cada: 9 } : { trazo, ancho: .6, grosor: .6, cada: 13 }))) : []),
  alCrear: (trazo, mapa) => {
    mapaL = mapa;
    trazo([...geo.sanFrancisco, ...geo.rio.slice(0, geo.corte + 1)], 'cauce-medido', 8);
    tramos = L.layerGroup().addTo(mapa);
    const rotulo = (en, texto, clase) => L.marker(en, { icon: L.divIcon({ html: `<b>${texto}</b>`, className: `rotulo ${clase}`, iconSize: null }), interactive: false, keyboard: false }).addTo(mapa);
    rotulo(geo.maipo.at(-1), 'Desemboca en el mar', 'mar');
    rotulo(geo.maipo[Math.round(geo.maipo.length * .5)], 'Río Maipo, sin mediciones aquí', 'maipo');
    crearCapas(mapa);
    crearComunas(mapa);
    // Muy de lejos no caben los animales ni todos los números.
    const alejar = () => mapa.getContainer().classList.toggle('de-lejos', mapa.getZoom() < 9);
    mapa.on('zoomend', alejar);
    alejar();
    tenir();
    document.querySelectorAll('#ver-capas button,#mas').forEach((b) => { b.disabled = false; });
    $('#abrir').hidden = false;
  },
});
// El mapa parte en el Mapocho; un botón lo aleja hasta el mar.
let hastaElMar = false;
function angosto() { return innerWidth < 992; }
const encuadreRio = () => [[...trazado, geo.mina, ...(hastaElMar ? geo.maipo : [])], margenes()];
$('#hasta-mar').addEventListener('click', (e) => {
  hastaElMar = !hastaElMar;
  figura.classList.toggle('con-mar', hastaElMar);
  elegirComuna('', false);
  verModo('');
  verOpciones(false);
  mapaL.closePopup();
  e.currentTarget.textContent = hastaElMar ? 'Ver solo el Mapocho' : 'Ver hasta el mar';
  mapaRio.verTodo();
});
// Lo que se suma sobre el río: los canales que riegan con su agua.
let capaCanales, red = [];
const redVisible = () => ($('#cuales').value ? red.filter((c) => c.mide) : red);
function crearCapas(mapa) {
  mapa.createPane('canales').style.zIndex = 350;
  capaCanales = L.layerGroup();
  pedir('/canales.json').then((r) => { red = r; pintarRed(); mapaRio.moverAgua(); }).catch(() => { botonCapa('canales').parentElement.hidden = $('#abrir [data-abrir=canales]').hidden = true; });
}
// Las comunas de la región. Al elegir una, en la lista o en el mapa, se marca su límite y el resto se aclara.
let comunas = [], limites, marcada = '';
function crearComunas(mapa) {
  mapa.createPane('comunas').style.zIndex = 340;
  limites = L.layerGroup().addTo(mapa);
  pedir('/comunas.json').then((r) => {
    comunas = r;
    frutas.repintar();
    for (const c of comunas) {
      c.forma = L.polygon(c.borde, { pane: 'comunas', className: 'limite', weight: 1.2, smoothFactor: .6 }).addTo(mapa)
        .bindTooltip(c.nombre, { sticky: true, className: 'nombre-comuna' })
        .on('click', () => elegirComuna(marcada === c.nombre ? '' : c.nombre));
    }
    if (marcada) elegirComuna(marcada);
  }).catch(() => { $('#limite').parentElement.hidden = true; });
}
function elegirComuna(nombre, mover = true) {
  const habia = marcada;
  marcada = nombre;
  $('#limite').value = nombre;
  if (!limites) return;
  limites.clearLayers();
  const c = comunas.find((x) => x.nombre === nombre);
  pintarComuna();
  if (c) {
    const fuera = [[-36, -74], [-36, -67], [-31, -67], [-31, -74]];
    L.polygon([fuera, ...c.borde], { pane: 'comunas', className: 'velo', stroke: false, interactive: false, smoothFactor: .6 }).addTo(limites);
    L.polygon(c.borde, { pane: 'comunas', className: 'limite-elegido', weight: 3.5, fill: false, interactive: false, smoothFactor: .6 }).addTo(limites);
    verModo('comuna');
    carta.scrollTop = 0;
    if (mover) mapaL.fitBounds(c.forma.getBounds(), { ...margenes(), maxZoom: 13, animate: !quieto });
  } else {
    if (modo === 'comuna') verModo('');
    if (habia && mover) encuadrar();
  }
}
function pintarComuna() {
  const c = comunas.find((x) => x.nombre === marcada), ficha = $('#ficha-comuna');
  if (!c) return;
  const rio = { dentro: 'El Mapocho pasa por esta comuna.', limite: 'El Mapocho pasa por el límite de esta comuna.' }[c.rio] ?? 'El Mapocho no pasa por esta comuna.';
  ficha.replaceChildren(crear('h3', c.nombre), crear('p', rio));
  if (c.puntos.length) {
    const lista = crear('ul');
    lista.append(...c.puntos.map((i) => {
      const e = geo.estaciones[i], li = crear('li'), b = crear('button', e.nombre), m = capa === 'ph' ? null : vista(e, capa);
      b.type = 'button';
      b.addEventListener('click', () => { verModo('agua'); mapaRio.elegir(i, false); });
      const dato = capa === 'ph' ? '' : !m ? 'sin medir' : m.fecha < DERRAME ? 'sin medir desde el derrame' : `${pasa(m, capa) ? `${cifra(veces(m, capa))}×` : 'bajo el máximo'}, ${fecha(m.fecha, false)}`;
      li.append(b, crear('span', dato));
      return li;
    }));
    ficha.append(crear('p', capa === 'ph' ? 'Puntos en el río' : `${geo.toxicos[capa].nombre} en el río`, 'titulo'), lista);
  } else if (c.rio) ficha.append(crear('p', 'No tenemos puntos de medición del río en esta comuna.'));
  const vive = geo.lugares.flatMap((l, i) => (l.comunas.includes(c.nombre) ? [[l, i]] : []));
  if (vive.length) {
    const lista = crear('ul');
    lista.append(...vive.map(([l, i]) => {
      const li = crear('li'), b = crear('button', l.nombre);
      b.type = 'button';
      b.addEventListener('click', () => { verModo('vida'); mapaVida.elegir(i, false); });
      li.append(b);
      return li;
    }));
    ficha.append(crear('p', 'Animales y plantas', 'titulo'), lista);
  }
  if (c.canales.length) {
    const n = c.canales.length, d = crear('details');
    d.append(crear('summary', n === 1 ? 'Un canal de riego con agua del Mapocho' : `${n} canales de riego con agua del Mapocho`), crear('p', `${c.canales.join(', ')}.`));
    ficha.append(d);
  }
}
$('#limite').addEventListener('change', (e) => elegirComuna(e.target.value));

// ¿De dónde es tu verdura? Responde por zona. No nombra productores ni dice si una verdura está contaminada o limpia.
const zonaDe = {{ZONA_DE}};
const VENTA = 'https://www.gob.cl/reportemapocho/';
const MINSAL = 'https://www.minsal.cl/ministerio-de-salud-restringe-venta-de-lechugas-solo-del-predio-donde-se-detecto-muestra-contaminada/';
// Lo que dice el Gobierno de lo que está a la venta, siempre con su excepción.
function ventaSegura(antes = '') {
  const p = crear('p', `${antes}El Gobierno informa que las hortalizas a la venta son seguras. Solo sigue restringida la lechuga del predio donde salió una muestra alterada (`);
  p.append(enlace('Reporte Mapocho', VENTA), ').');
  return p;
}
function respuestaZona(c) {
  const z = zonaDe(c, muestrasCanales(), geo.toxicos, DERRAME), caja = crear('div', '', `juicio-zona ${z.nivel}`);
  const [titulo, texto] = {
    posible: ['Zona posiblemente contaminada', `${z.sobre.length === 1 ? `El canal ${z.sobre[0]} superó` : `${z.sobre.length} canales que riegan aquí superaron`} el máximo de algún metal para riego después del derrame.`],
    bajo: ['Se riega con agua del Mapocho', `Las muestras de sus canales estaban bajo el máximo de metales para riego. ${z.medidos === 1 ? 'Solo se midió un canal' : `Se midieron ${z.medidos} canales`} de ${c.canales.length}.`],
    'sin-medir': ['Hay canales del Mapocho, sin medir', 'No encontramos muestras oficiales de sus canales después del derrame.'],
    'sin-canales': ['Sin canales del Mapocho registrados', 'No aparecen en la red oficial de canales de 2020. Eso no prueba con qué agua se regó cada predio.'],
  }[z.nivel];
  caja.append(crear('b', titulo));
  caja.append(crear('p', texto));
  if (z.nivel === 'sin-canales') return caja;
  const p = ventaSegura('Es la zona, no tu verdura. ');
  const mas = crear('details'), m = crear('p', 'El 26 de diciembre, Salud informó que ninguna bocatoma traía más cobre o manganeso que los niveles históricos del río (');
  m.append(enlace('Ministerio de Salud', MINSAL), ').');
  mas.append(crear('summary', 'Saber más'), ...(z.ultima ? [crear('p', `Última muestra: ${fecha(z.ultima, false)}. Puede haber cambiado.`)] : []), m, crear('p', 'Depende del agua de cada predio: pregunta en el puesto con cuál se regó.'));
  caja.append(p, mas);
  return caja;
}
// De qué zona viene cada verdura, según las muestras oficiales de los canales que riegan ahí. El color es de la zona, no de la verdura.
const ZONAS = {
  posible: 'Zona posiblemente contaminada',
  nose: 'No se sabe',
  bajo: 'Se riega con el Mapocho, bajo el máximo',
  fuera: 'Sin canales del Mapocho',
};
const PEOR = Object.keys(ZONAS);
// ODEPA informa a veces la provincia. Ahí se miran todas sus comunas.
const PROVINCIAS = {
  Chacabuco: ['Colina', 'Lampa', 'Tiltil'],
  Cordillera: ['Puente Alto', 'Pirque', 'San José de Maipo'],
  Maipo: ['San Bernardo', 'Buin', 'Calera de Tango', 'Paine'],
  Melipilla: ['Melipilla', 'Alhué', 'Curacaví', 'María Pinto', 'San Pedro'],
  Talagante: ['Talagante', 'El Monte', 'Isla de Maipo', 'Padre Hurtado', 'Peñaflor'],
};
function zonaVerdura(tipo, lugar) {
  if (tipo !== 'rm') return { nivel: 'fuera' };
  if (!comunas.length) return { nivel: 'nose' };
  const suyas = comunas.filter((c) => (PROVINCIAS[lugar] ?? [lugar]).includes(c.nombre));
  if (!suyas.length) return { nivel: 'nose', falta: 'comuna' };
  const vistas = suyas.map((c) => ({ c, z: zonaDe(c, muestrasCanales(), geo.toxicos, DERRAME) }));
  const con = (n) => vistas.filter(({ z }) => z.nivel === n);
  if (con('posible').length) return { nivel: 'posible', donde: con('posible').map(({ c }) => c.nombre), canales: [...new Set(con('posible').flatMap(({ z }) => z.sobre))], ultima: con('posible').map(({ z }) => z.ultima).sort().at(-1) };
  if (con('sin-medir').length) return { nivel: 'nose', falta: 'muestra' };
  return { nivel: con('bajo').length ? 'bajo' : 'fuera' };
}
const zonasDe = (x) => x.de.flatMap((o) => (o.detalle.length ? o.detalle : ['']).map((d) => ({ ...zonaVerdura(o.tipo, d), lugar: d || o.region })));
const peorZona = (l) => PEOR.find((n) => l.some((z) => z.nivel === n));
const juntas = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0]);
function explicarZona(z) {
  const caja = crear('div', '', `veredicto-zona z-${z.nivel}`);
  caja.append(crear('b', ZONAS[z.nivel]));
  caja.append(crear('p', z.nivel === 'posible' ? `En ${juntas(z.donde)}, ${z.canales.length === 1 ? `el canal ${z.canales[0]} superó` : `los canales ${juntas(z.canales)} superaron`} el máximo de algún metal para riego. Última muestra: ${fecha(z.ultima, false)}. Es la zona, no tu verdura: depende del agua de cada predio.`
    : z.nivel === 'bajo' ? 'Las muestras oficiales de sus canales estaban bajo el máximo de metales para riego.'
      : z.nivel === 'fuera' ? 'No aparecen canales del Mapocho en la red oficial de 2020. Eso no prueba con qué agua se regó cada predio.'
        : z.falta === 'muestra' ? 'Hay canales del Mapocho, pero no encontramos muestras oficiales después del derrame.'
          : 'ODEPA solo dice "Región Metropolitana", sin la comuna. Pregunta en el puesto dónde se cosechó.'));
  if (z.nivel === 'posible') caja.append(ventaSegura());
  return caja;
}
// Un toque: se abre la cámara, lee el código y responde. Solo si no tenemos el producto se pide agregarlo.
const escaner = $('#escaner'), visor = $('#visor'), formProducto = $('#form-producto');
const aviso = (...t) => $('#producto').replaceChildren(...t.map((x) => (typeof x === 'string' ? crear('p', x) : x)));
function verOrigen(v) {
  if (v === 'Otra región') return [crear('p', 'Viene de otra región. Los canales del Mapocho solo riegan en la Metropolitana.')];
  const c = comunas.find((x) => x.nombre === v);
  if (!c) return [crear('p', `Viene de ${v}. No pudimos cargar los datos de su zona.`)];
  const ver = crear('button', `Ver ${v} en el mapa`);
  ver.type = 'button';
  ver.addEventListener('click', () => { escaner.close(); ponerCapa('canales', true); elegirComuna(v); $('#tablero-rio').scrollIntoView({ behavior: quieto ? 'auto' : 'smooth' }); });
  return [respuestaZona(c), ver];
}
let codigoVisto = '', nombreVisto = '';
// El nombre sale siempre arriba: de nuestra base, de lo que escribió la persona en este teléfono, de la copia de productos chilenos o de Open Food Facts.
function misNombres() { try { return JSON.parse(localStorage.getItem('productos')) ?? {}; } catch { return {}; } }
async function nombreAbierto(codigo) {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(codigo)}?product_type=all&fields=product_name,product_name_es,generic_name,generic_name_es,brands,quantity`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok && r.status !== 404) throw new Error(r.status);
  const p = (await r.json()).product ?? {};
  const que = p.product_name_es || p.product_name || p.generic_name_es || p.generic_name || '', marca = (p.brands ?? '').split(',')[0].trim();
  if (!que) return marca;
  return [que, que.toLowerCase().includes(marca.toLowerCase()) ? '' : marca, p.quantity].filter(Boolean).join(', ');
}
async function buscarCodigo(codigo) {
  codigoVisto = codigo;
  nombreVisto = '';
  aviso('Buscando…');
  $('#otra').hidden = false;
  const nuestro = (await pedir('/productos.json').catch(() => ({})))[codigo];
  const [copiado, noEsCultivo] = nuestro ? [] : (await pedir('/productos-abiertos.json').catch(() => ({})))[codigo] ?? [];
  const nombre = nuestro?.nombre ?? misNombres()[codigo] ?? copiado ?? await nombreAbierto(codigo).catch(() => '');
  if (codigo !== codigoVisto) return;
  nombreVisto = nombre;
  const titulo = crear('h2', nombre || 'No lo tenemos');
  if (nuestro?.origenes?.length) {
    // Un producto puede venir de más de una comuna: la etiqueta más nueva va primero.
    const suyos = [...nuestro.origenes].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    aviso(titulo, ...suyos.flatMap((o) => [crear('p', `${o.comuna}, según una etiqueta del ${fecha(o.fecha)}`), ...verOrigen(o.comuna)]), crear('p', 'El origen puede cambiar. Compáralo con tu etiqueta.', 'chico'));
  } else if (noEsCultivo) {
    aviso(titulo, 'No es una fruta ni una verdura. Aquí solo revisamos la zona de lo que se cultiva.');
  } else {
    aviso(titulo, nombre ? 'Falta saber de dónde viene. Agrégalo y te decimos cómo está su zona.' : 'Agrégalo y te decimos cómo está su zona.');
    formProducto.reset();
    formProducto.classList.remove('enviado');
    formProducto.querySelector('[role="status"]').textContent = 'Lo revisamos antes de publicarlo.';
    $('#p-nombre').value = nombre;
    // Si ya sabemos qué es, solo falta la comuna.
    $('#p-nombre').hidden = $('[for=p-nombre]').hidden = Boolean(nombre);
    formProducto.hidden = false;
  }
  $('#producto').focus({ preventScroll: true });
}
// Va por el mismo camino que los datos: a revisión, en privado. Se arma antes de que lo tome el envío general.
formProducto.addEventListener('submit', () => {
  const d = new FormData(formProducto), hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Santiago' });
  nombreVisto = d.get('nombre').trim();
  formProducto.elements.dato.value = `Producto ${codigoVisto}: ${nombreVisto}\nComuna de origen según la etiqueta: ${d.get('comuna')}\nVisto el ${hoy}`;
  try { localStorage.setItem('productos', JSON.stringify({ ...misNombres(), [codigoVisto]: nombreVisto })); } catch { /* sin almacenamiento */ }
  formProducto.classList.add('enviado');
  // La respuesta sale al tiro: no espera a que lo aprobemos.
  const v = d.get('comuna');
  aviso(crear('h2', nombreVisto), ...(v === 'No lo dice' ? [crear('p', 'Sin la comuna no podemos saber cómo está su zona. Pregunta en el puesto dónde se cosechó.')] : [...(v === 'Otra región' ? [] : [crear('p', `Cosechado en ${v}`)]), ...verOrigen(v)]));
});
// La cámara usa el lector del propio navegador. Donde no existe, como en iPhone, se carga el nuestro al usarla.
let camara, intento = 0;
function apagarCamara() {
  intento++;
  camara?.getTracks().forEach((t) => t.stop());
  camara = undefined;
  visor.hidden = true;
  $('#camara').srcObject = null;
}
const FORMATOS = ['ean_13', 'ean_8', 'upc_a'];
let lector;
function pedirLector() {
  lector ??= (async () => {
    const hay = 'BarcodeDetector' in window ? await BarcodeDetector.getSupportedFormats().catch(() => []) : [];
    if (hay.includes('ean_13')) return new BarcodeDetector({ formats: FORMATOS.filter((f) => hay.includes(f)) });
    await new Promise((bien, mal) => {
      const s = crear('script');
      s.src = '/lector/lector.js';
      s.onload = bien;
      s.onerror = mal;
      document.head.append(s);
    });
    const { BarcodeDetector: Lector, prepareZXingModule } = BarcodeDetectionAPI;
    await prepareZXingModule({ overrides: { locateFile: (f) => `/lector/${f}` }, fireImmediately: true });
    return new Lector({ formats: FORMATOS });
  })().catch((e) => { lector = undefined; throw e; });
  return lector;
}
async function escanear() {
  apagarCamara();
  const este = intento, video = $('#camara');
  codigoVisto = '';
  formProducto.hidden = true;
  $('#otra').hidden = true;
  $('#otra').textContent = 'Escanear otra';
  if (!escaner.open) escaner.showModal();
  if (!navigator.mediaDevices?.getUserMedia) return aviso(crear('h2', 'Ábrelo en tu teléfono'), 'Aquí no encontramos una cámara para leer el código.');
  aviso('Abriendo la cámara…');
  try {
    // La cámara y el lector parten juntos, para no esperar dos veces.
    pedir('/productos-abiertos.json').catch(() => {});
    const leyendo = pedirLector();
    leyendo.catch(() => {});
    const flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
    if (este !== intento) return flujo.getTracks().forEach((t) => t.stop());
    camara = video.srcObject = flujo;
    visor.hidden = false;
    aviso('Apunta al código de barras', crear('p', 'La imagen no sale de tu teléfono.', 'chico'));
    await video.play();
    const lee = await leyendo;
    while (este === intento) {
      const [c] = await lee.detect(video).catch(() => []);
      if (este !== intento) return;
      if (c) { navigator.vibrate?.(60); apagarCamara(); return buscarCodigo(c.rawValue); }
      await new Promise((r) => setTimeout(r, 100));
    }
  } catch (e) {
    if (este !== intento) return;
    apagarCamara();
    if (e?.name === 'NotFoundError') return aviso(crear('h2', 'Ábrelo en tu teléfono'), 'Aquí no encontramos una cámara para leer el código.');
    aviso(crear('h2', 'No pudimos abrir la cámara'), e?.name === 'NotAllowedError' ? 'Dale permiso a la cámara en tu navegador y prueba de nuevo.' : 'Revisa tu conexión y prueba de nuevo.');
    $('#otra').textContent = 'Probar de nuevo';
    $('#otra').hidden = false;
  }
}
$('#mi-verdura').addEventListener('click', escanear);
$('#otra').addEventListener('click', escanear);
// En el teléfono el lector se deja listo apenas la página descansa, salvo que la persona ahorre datos.
if (matchMedia('(pointer: coarse)').matches && !navigator.connection?.saveData) addEventListener('load', () => setTimeout(() => {
  pedirLector().then((l) => l.detect(new ImageData(8, 8))).catch(() => {});
}, 1500));
escaner.addEventListener('close', () => { codigoVisto = ''; apagarCamara(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && camara) escaner.close(); });
const largoDe = (c) => c.trazo.reduce((t, p) => t + p.length, 0);
const puntosCanal = {}, lineas = new Map();
function pintarRed() {
  if (!capaCanales) return;
  const id = capa === 'ph' ? null : capa;
  const medidas = id ? Object.fromEntries(canalesDe(id, dia).map((m) => [m.nombre.toLowerCase(), m])) : {};
  capaCanales.clearLayers();
  pintarLista();
  for (const c of [...redVisible()].sort((a, b) => Boolean(medidas[a.mide]) - Boolean(medidas[b.mide]))) {
    const m = medidas[c.mide];
    const globo = crear('div', '', 'globo');
    globo.append(crear('b', `Canal ${m ? m.nombre : c.nombre}`));
    if (m) {
      const v = veces(m, id), p = crear('p', `${fecha(m.fecha, false)}, `);
      p.append(enlace(`${m.quien}, ${m.documento}`, m.url));
      globo.append(crear('p', `${geo.toxicos[id].nombre}: ${pasa(m, id) ? `${cifra(v)} veces el máximo para riego` : 'bajo el máximo para riego'}`), p);
    } else globo.append(crear('p', id ? `Sin mediciones de ${geo.toxicos[id].nombre.toLowerCase()}${dia ? ` el ${fecha(dia)}` : ''}. Riega con agua del Mapocho.` : 'Riega con agua del Mapocho.'));
    L.polyline(c.trazo, { pane: 'canales', className: `canal${m ? '' : ' sin-medir'}`, color: '#6b5b9a', weight: c.mide ? 4.5 : 2.5 }).bindPopup(globo).addTo(capaCanales);
    // Una línea invisible más gruesa, para poder tocar el canal con el dedo.
    lineas.set(c, L.polyline(c.trazo, { pane: 'canales', opacity: 0, weight: 14 }).bindPopup(globo).addTo(capaCanales));
    // La medición va en un punto a mitad del canal, con los colores del tóxico. Uno por medición, en su tramo más largo.
    if (m && !red.some((o) => o.mide === c.mide && largoDe(o) > largoDe(c))) {
      const tramo = c.trazo.reduce((a, b) => (b.length > a.length ? b : a));
      const v = veces(m, id);
      puntosCanal[c.mide] = L.marker(tramo[Math.floor(tramo.length / 2)], { title: `Canal ${m.nombre}`, icon: L.divIcon({ className: `punto-canal ${pasa(m, id) ? nivel(v) : 'n0'}`, iconSize: null }), zIndexOffset: -300 }).bindPopup(globo).addTo(capaCanales);
    }
  }
}
// Encienden y apagan lo que va sobre el río. El río no se apaga nunca.
const CAPAS = {
  contaminacion: (ver) => { figura.classList.toggle('sin-contaminacion', !ver); mapaRio.mostrar(ver); if (ver) tramos.addTo(mapaL); else tramos.remove(); if (!ver && (modo === 'agua' || (modo === 'lista' && enLista === 'contaminacion'))) verModo(''); frutas.acomodar(); },
  verduras: (ver) => { frutas.mostrar(ver); frutas.verCosechas(ver); if (!ver && modo === 'frutas') verModo(''); },
  animales: (ver) => { mapaVida.mostrar(ver); if (!ver && (modo === 'vida' || (modo === 'lista' && enLista === 'animales'))) verModo(''); frutas.acomodar(); },
  canales: (ver) => { if (ver) capaCanales.addTo(mapaL); else { capaCanales.remove(); if (modo === 'lista' && enLista === 'canales') verModo(''); } mapaRio.moverAgua(); },
};
const botonCapa = (cual) => $(`#ver-capas [data-ver=${cual}]`);
const seVe = (cual) => botonCapa(cual).getAttribute('aria-pressed') === 'true';
// Una capa escondida deja su botón en gris.
function marcarApagadas() {
  document.querySelectorAll('#abrir button').forEach((b) => { const no = !seVe(b.dataset.abrir); b.classList.toggle('apagada', no); b.title = no ? 'No se está viendo en el mapa' : ''; });
}
marcarApagadas();
function ponerCapa(cual, ver) {
  if (!mapaL || ver === seVe(cual)) return;
  botonCapa(cual).setAttribute('aria-pressed', ver);
  marcarApagadas();
  CAPAS[cual](ver);
}
document.querySelectorAll('#ver-capas [data-ver]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.ver === 'canales') canalesSolos = false;
  ponerCapa(b.dataset.ver, !seVe(b.dataset.ver));
}));
// Los botones de la derecha abren a la izquierda la lista de cada capa. Al tocar algo de la lista se ve en el mapa.
let enLista = '';
const abierta = () => (modo === 'lista' ? enLista : { agua: 'contaminacion', vida: 'animales', frutas: 'verduras' }[modo]);
const listaALaVista = () => modo === 'lista' || (modo === 'frutas' && frutas.lista());
function marcarAbrir() {
  marcoVentana.dataset.capa = abierta() ?? '';
  document.querySelectorAll('#abrir button').forEach((b) => b.setAttribute('aria-expanded', b.dataset.abrir === abierta()));
}
$('#abrir').addEventListener('click', (e) => {
  const cual = e.target.closest('button')?.dataset.abrir;
  if (!cual) return;
  if (abierta() === cual && listaALaVista()) return verModo('');
  if (cual === 'canales') canalesSolos = false;
  ponerCapa(cual, true);
  if (cual === 'verduras') return frutas.abrirLista();
  enLista = cual;
  verModo('lista');
  marcarAbrir();
  pintarLista();
  carta.scrollTop = 0;
});
const ESTADO = Object.fromEntries(LEYENDA.vida);
const LISTAS = {
  contaminacion: () => [capa === 'ph' ? 'pH en el río' : `${geo.toxicos[capa].nombre} en el río`, 'Desde la cordillera hacia abajo. Toca un punto para ver sus mediciones.', geo.estaciones.map((e, i) => {
    const m = capa === 'ph' ? null : vista(e, capa), viejo = m && m.fecha < DERRAME;
    const nota = capa === 'ph' ? (e.nombre === 'Los Almendros' && phVisto !== null ? `pH ${fmt(phVisto, 2)}` : 'No se mide en vivo') : !m ? 'Sin medir' : viejo ? 'Sin medir desde el derrame' : `${pasa(m, capa) ? `${cifra(veces(m, capa))} veces el máximo` : 'Bajo el máximo'}, ${fecha(m.fecha, false)}`;
    return { nombre: e.nombre, nota, color: m && !viejo ? (pasa(m, capa) ? nivel(veces(m, capa)) : 'n0') : '', ver: () => { verModo('agua'); mapaRio.elegir(i); } };
  })],
  animales: () => ['Animales y plantas', 'Desde la cordillera hacia abajo. Toca un lugar para ver qué vive ahí.', geo.lugares.flatMap((l, i) => {
    const x = l.grupos[grupo];
    return x ? [{ nombre: l.nombre, nota: ESTADO[x.tipo] ?? '', foto: x.foto, ver: () => { verModo('vida'); mapaVida.elegir(i); } }] : [];
  })],
  canales: () => {
    const id = capa === 'ph' ? null : capa, medidas = id ? canalesDe(id, dia) : [];
    const dibujado = (k) => red.some((c) => c.mide === k);
    const con = medidas.map((m) => {
      const k = m.nombre.toLowerCase();
      return { nombre: m.nombre, nota: `${pasa(m, id) ? `${cifra(veces(m, id))} veces el máximo` : 'Bajo el máximo'}, ${fecha(m.fecha, false)}`, color: pasa(m, id) ? nivel(veces(m, id)) : 'n0', ver: dibujado(k) ? () => verCanal((c) => c.mide === k) : null };
    });
    const ya = new Set(medidas.map((m) => m.nombre.toLowerCase()));
    const sin = [...new Set(red.filter((c) => !ya.has(c.mide)).map((c) => c.nombre))].sort((a, b) => a.localeCompare(b, 'es'));
    return ['Canales de riego', id ? `Los medidos van primero, con su ${geo.toxicos[id].nombre.toLowerCase()}. Toca uno para verlo en el mapa.` : 'Toca uno para verlo en el mapa.', [...con, ...sin.map((n) => ({ nombre: n, nota: 'Sin medir', color: '', ver: () => verCanal((c) => c.nombre === n && !ya.has(c.mide)) }))]];
  },
};
function pintarLista() {
  if (modo !== 'lista') return;
  const [titulo, nota, filas] = LISTAS[enLista](), ul = crear('ul');
  ul.append(...filas.map((f) => {
    const li = crear('li'), b = crear(f.ver ? 'button' : 'div', '', 'fila'), marca = crear('i', '', f.color ?? ''), texto = crear('span');
    if (f.foto) { const img = crear('img'); img.src = `/fotos/especies/${f.foto}.webp`; img.alt = ''; marca.append(img); }
    if (enLista === 'animales') { marca.classList.add('foto'); if (!f.foto) marca.textContent = '🐾'; }
    texto.append(crear('b', f.nombre), crear('small', f.nota));
    b.append(marca, texto);
    if (f.ver) { b.type = 'button'; b.addEventListener('click', () => { f.ver(); carta.scrollTop = 0; }); }
    li.append(b);
    return li;
  }));
  $('#ficha-lista').replaceChildren(crear('h3', titulo), crear('p', nota, 'chico'), ul);
}
// Muestra un canal en el mapa: abre su globo a mitad de su tramo más largo.
function verCanal(cual) {
  if ($('#cuales').value && !redVisible().some(cual)) { $('#cuales').value = ''; pintarRed(); mapaRio.moverAgua(); }
  // En el celular la lista se cierra para dejar ver el canal, y el mapa se acomoda antes de abrir el globo.
  if (angosto()) { verModo(''); if (!marcada && !frutas.alejado()) mapaRio.verTodo(false); }
  const c = red.filter(cual).sort((a, b) => largoDe(b) - largoDe(a))[0];
  const tramo = c.trazo.reduce((a, b) => (b.length > a.length ? b : a));
  const linea = lineas.get(c);
  if (!linea) return;
  // El globo no puede quedar bajo el panel ni los botones.
  Object.assign(linea.getPopup().options, angosto() ? { autoPanPaddingTopLeft: [10, 10], autoPanPaddingBottomRight: [10, 90] } : { autoPanPaddingTopLeft: [ventanaGrande() ? 400 : 20, 80], autoPanPaddingBottomRight: [20, 20] });
  linea.openPopup(tramo[Math.floor(tramo.length / 2)]);
}
$('#cuales').addEventListener('change', () => { pintarRed(); mapaRio.moverAgua(); });
// En el celular el panel va sobre el mapa: al elegir algo, la página baja lo justo para ver su ficha.
for (const q of ['#camino', '#grupo']) $(q).addEventListener('change', () => { if (angosto() && modo) requestAnimationFrame(() => carta.scrollIntoView({ block: 'nearest', behavior: quieto ? 'auto' : 'smooth' })); });
$('#toxico').addEventListener('change', (e) => { verCapa(e.target.value); if (capa === 'ph' && modo) mapaRio.elegir(1); });
$('#ir-a').addEventListener('change', (e) => { const i = e.target.value; if (i === '') return; e.target.value = ''; verModo('agua'); mapaRio.elegir(Number(i)); });
$('#fecha').addEventListener('change', (e) => elegirDia(e.target.value));
function verCapa(id) {
  if (capa === id && $('#tablero-rio').dataset.capa) return;
  capa = id;
  $('#tablero-rio').dataset.capa = figura.dataset.capa = id;
  $('#toxico').value = id;
  leyenda($('.leyenda'), id === 'ph' ? 'ph' : 'metal');
  if (id !== 'ph') $('.leyenda').append(crear('strong', `Máximo de ${geo.toxicos[id].nombre.toLowerCase()} para riego: ${fmt(geo.toxicos[id].max, 3)} mg/L. No es el límite para beber.`));
  if (!fechasDe(id).includes(dia)) dia = '';
  pintarTodo();
}
function pintarTodo() {
  pintarFrase();
  tenir();
  pintarFechas();
  pintarFichas();
  pintarCanales();
  pintarRed();
  pintarComuna();
  mapaRio.pintar();
  frutas.acomodar();
}
// Días con muestras de un metal desde el derrame, en el río o en los canales.
function fechasDe(id) {
  if (id === 'ph') return [];
  const dias = [...geo.estaciones.flatMap((e) => todas(e)), ...muestrasCanales()].filter((m) => m[id] && m.fecha >= DERRAME).map((m) => m.fecha.slice(0, 10));
  return [...new Set(dias)].sort();
}
let canalesSolos = false;
function elegirDia(d) {
  dia = d;
  if (d) ponerCapa('contaminacion', true);
  // Si ese día solo se midieron canales, se muestran; al cambiar de día se vuelven a apagar.
  const soloCanales = d !== '' && !geo.estaciones.some((e) => delDia(e, capa, d).length);
  if (soloCanales && !seVe('canales')) { ponerCapa('canales', true); canalesSolos = true; }
  else if (!soloCanales && canalesSolos) { ponerCapa('canales', false); canalesSolos = false; }
  pintarTodo();
}
function pintarFechas() {
  const dias = fechasDe(capa);
  $('#fechas').hidden = $('#comparar').hidden = !dias.length;
  if (!dias.length) return;
  $('#fecha').replaceChildren(...['', ...dias].map((d) => { const o = crear('option', d ? fecha(d) : 'Lo último de cada punto'); o.value = d; return o; }));
  $('#fecha').value = dia;
  // Tabla: lugares hacia abajo, en el orden del río, y fechas hacia el lado.
  $('#comparar-texto').textContent = `Cuántas veces se pasó el ${geo.toxicos[capa].nombre.toLowerCase()} del máximo para riego. Toca una fecha para verla en el mapa.`;
  const cabeza = crear('tr');
  cabeza.append(crear('th', 'Lugar'), ...dias.map((d) => {
    const th = crear('th', '', d === dia ? 'elegido' : ''), b = crear('button', fecha(d));
    b.type = 'button'; b.dataset.dia = d === dia ? '' : d;
    b.setAttribute('aria-pressed', d === dia);
    th.scope = 'col'; th.append(b);
    return th;
  }));
  const filaDe = (nombre, muestras, i) => {
    const tr = crear('tr'), th = crear('th', nombre);
    th.scope = 'row';
    tr.append(th, ...dias.map((d) => {
      const hay = muestras.filter((m) => m[capa] && m.fecha.startsWith(d)).sort((a, b) => a[capa].valor - b[capa].valor);
      const td = crear('td', '', d === dia ? 'elegido' : '');
      if (!hay.length) { td.append(crear('span', 'Sin muestra', 'oculto')); return td; }
      const alta = hay.at(-1), cuanto = (m) => (pasa(m, capa) ? cifra(veces(m, capa)) : 'bajo');
      const textos = [...new Set(hay.map(cuanto))];
      const b = crear('button', textos.join(' y ') + (textos.at(-1) === 'bajo' ? '' : '×'), pasa(alta, capa) ? nivel(veces(alta, capa)) : 'n0');
      b.type = 'button'; b.dataset.dia = d;
      if (i !== undefined) b.dataset.punto = i; else b.dataset.canal = nombre.toLowerCase();
      b.title = hay.map((m) => `${m.quien}: ${m[capa].bajo ? 'menos de ' : ''}${fmt(m[capa].valor, 4)} mg/L`).join('. ');
      td.append(b);
      return td;
    }));
    return tr;
  };
  const grupo = (nombre, filas) => {
    const cuerpo = crear('tbody');
    if (nombre) { const tr = crear('tr', '', 'grupo'), th = crear('th', nombre); th.colSpan = dias.length + 1; th.scope = 'rowgroup'; tr.append(th); cuerpo.append(tr); }
    cuerpo.append(...filas);
    return cuerpo;
  };
  const rio = geo.estaciones.map((e, i) => [e, i]).filter(([e]) => todas(e).some((m) => m[capa] && m.fecha >= DERRAME)).map(([e, i]) => filaDe(e.nombre, todas(e), i));
  // De los canales, los medidos más de un día: son los que se pueden comparar.
  const porCanal = {};
  for (const m of muestrasCanales()) if (m[capa]) (porCanal[m.nombre.toLowerCase()] ??= []).push(m);
  const comparables = Object.values(porCanal).filter((l) => new Set(l.map((m) => m.fecha.slice(0, 10))).size > 1).map((l) => filaDe(l[0].nombre, l));
  const thead = crear('thead');
  thead.append(cabeza);
  $('#comparar-tabla').replaceChildren(thead, grupo('En el río', rio), ...(comparables.length ? [grupo('En canales medidos más de un día', comparables)] : []));
}
document.addEventListener('click', (e) => {
  const marcado = e.target.closest('button[data-dia]');
  if (marcado) {
    const { dia: d, punto, canal } = marcado.dataset, lejos = marcado.closest('#comparar');
    elegirDia(d);
    if (punto) { verModo('agua'); mapaRio.elegir(Number(punto)); }
    if (canal) {
      verModo('');
      if (!seVe('canales')) { ponerCapa('canales', true); canalesSolos = true; }
      puntosCanal[canal]?.openPopup();
    }
    // Desde la tabla se vuelve al mapa, que está más arriba.
    if (lejos) alMapa();
    return;
  }
  const id = e.target.closest('button[data-capa]')?.dataset.capa;
  if (id) { ponerCapa('contaminacion', true); verCapa(id); }
});

// Mapa de flora y fauna.
// De acompañantes, las fotos van chicas y al lado del punto, para no tapar los números del río.
const CORRIDO = { 'Nacimiento del Mapocho': 'corrido-a', 'Club de Golf Los Leones': 'corrido-b', 'Santiago Centro': 'corrido-c' };
let grupo = 'todos';
const mapaVida = tablero($('#tablero-vida'), geo.lugares, {
  tipo: 'vida',
  alTocar: () => verModo('vida'),
  encuadre: () => encuadreRio(),
  icono: (l) => {
    const x = l.grupos[grupo], lado = CORRIDO[l.nombre] ?? '';
    if (!x) return { html: `<span></span><b>${l.nombre}</b>`, clase: `sin ${lado}` };
    return { html: `<span>${x.foto ? `<img src="/fotos/especies/${x.foto}.webp" alt="">` : '🐾'}</span><b>${l.nombre}</b>`, clase: `foto ${x.tipo} ${lado}` };
  },
});
function verGrupo(g) {
  grupo = g;
  $('#grupo').value = g;
  // En las fichas va el texto del grupo; en las listas de abajo, "Todo" muestra cada elemento.
  document.querySelectorAll('#tablero-vida .panel [data-grupo]').forEach((x) => { x.hidden = x.dataset.grupo !== g; });
  document.querySelectorAll('.mortalidad [data-grupo], .especies [data-grupo], .fondo-texto').forEach((x) => {
    x.hidden = g === 'todos' ? x.classList.contains('nada') : x.dataset.grupo !== g;
  });
  document.querySelectorAll('.viven').forEach((v) => {
    const especies = [...v.querySelectorAll('li')];
    especies.forEach((x) => { x.hidden = g !== 'todos' && x.dataset.de !== g; });
    v.classList.toggle('filtrada', g !== 'todos');
    v.hidden = especies.every((x) => x.hidden);
  });
  const primero = geo.lugares.findIndex((l) => l.grupos[g]);
  if (!geo.lugares[mapaVida.actual()].grupos[g] && primero >= 0) mapaVida.elegir(primero);
  else mapaVida.pintar();
}
$('#grupo').addEventListener('change', (e) => {
  ponerCapa('animales', true);
  verModo('vida');
  verGrupo(e.target.value);
  frutas.acomodar();
});
document.querySelectorAll('.ver-mas').forEach((b) => b.addEventListener('click', () => {
  const abierta = b.parentElement.classList.toggle('abierta');
  b.setAttribute('aria-expanded', abierta);
  b.dataset.texto ??= b.textContent;
  b.textContent = abierta ? 'Ver menos' : b.dataset.texto;
}));
document.querySelectorAll('.mortalidad button').forEach((b) => b.addEventListener('click', () => {
  if (grupo === 'todos') verGrupo(b.parentElement.dataset.grupo);
  ponerCapa('animales', true);
  verModo('vida');
  mapaVida.elegir(Number(b.dataset.lugar));
  alMapa();
}));

// Ficha de un punto: qué tan pasado está hoy el metal elegido y quién lo ha medido.
const QUIEN = { estado: 'Estado', local: 'Municipio o Gobierno de Santiago', empresa: 'La empresa' };
const veces = (m, id) => m[id].valor / geo.toxicos[id].max;
const pasa = (m, id) => !m[id].bajo && veces(m, id) > 1;
const enlace = (texto, url) => { const a = crear('a', texto); a.href = url; return a; };
function barra(m, id, tope, titulo, detalle) {
  const li = crear('li', '', `de-${m.tipo ?? 'estado'}`);
  const v = veces(m, id);
  const riel = crear('span', '', 'riel');
  const relleno = crear('i');
  relleno.style.width = `${Math.max(1.5, (v / tope) * 100)}%`;
  riel.append(relleno);
  li.append(crear('b', titulo), crear('strong', pasa(m, id) ? `${cifra(v)}×` : 'bajo'), riel, detalle);
  return li;
}
function pintarFichas() {
  geo.estaciones.forEach((e, n) => {
    const caja = document.querySelectorAll('#tablero-rio .ficha')[n];
    if (capa === 'ph') {
      const p = crear('p', e.nombre === 'Los Almendros' ? 'Aquí está la única estación en vivo. ' : 'Aquí el pH no se mide en vivo. Elige un metal para ver sus análisis.');
      if (e.nombre === 'Los Almendros') p.append(enlace('Ver cómo cambió el pH', '#estacion'));
      caja.replaceChildren(p);
      return;
    }
    const nombre = geo.toxicos[capa].nombre.toLowerCase();
    const lista = todas(e).filter((m) => m[capa]);
    if (!lista.length) {
      const p = crear('p', `No encontramos mediciones oficiales de ${nombre} en este punto. `);
      p.append(enlace('¿Conoces una? Súbela.', '#aportar'));
      caja.replaceChildren(p);
      return;
    }
    const m = vista(e, capa);
    if (!m) {
      const u = lista[0], p = crear('p', `El ${fecha(dia)} no se midió ${nombre} aquí. La última muestra es del ${fecha(u.fecha, false)}. `), b = crear('button', 'Ver lo último');
      b.type = 'button'; b.dataset.dia = '';
      p.className = 'tambien'; p.append(b);
      caja.replaceChildren(p);
      return;
    }
    const v = veces(m, capa);
    const dato = crear('p', '', `veredicto ${pasa(m, capa) ? 'alto' : ''}`);
    dato.append(crear('strong', pasa(m, capa) ? cifra(v) : 'Bajo'), pasa(m, capa) ? ' veces el máximo para riego' : ' el máximo para riego');
    const partes = [dato, crear('p', `${m.fecha < DERRAME ? 'Antes del derrame: ' : ''}${m[capa].bajo ? 'menos de ' : ''}${fmt(m[capa].valor, 4)} mg/L de ${nombre}, el ${fecha(m.fecha, false)}${dia ? '' : ` (${hace(m.fecha)})`}.`)];
    const previa = lista.find((x) => x.fecha.slice(0, 10) < m.fecha.slice(0, 10) && x.fecha >= DERRAME);
    if (previa) partes.push(crear('p', `La muestra anterior, del ${fecha(previa.fecha, false)}, dio ${pasa(previa, capa) ? `${cifra(veces(previa, capa))} veces` : 'bajo el máximo'}.`));
    if (m.nota && m.quien === 'SISS' && capa === 'manganeso') partes.push(crear('p', m.nota));
    if (lista.length > 1) {
      const tope = Math.max(1, ...lista.map((x) => veces(x, capa)));
      const ol = crear('ol', '', 'barras');
      ol.append(...lista.map((x) => {
        const pie = crear('small');
        pie.append(enlace(x.quien, x.url), x.lugar ? `, ${x.lugar}` : '');
        const li = barra(x, capa, tope, fecha(x.fecha, false), pie);
        if (dia && x.fecha.startsWith(dia)) li.classList.add('elegida');
        return li;
      }));
      const clave = crear('p', '', 'clave');
      clave.append(...[...new Set(lista.map((x) => x.tipo))].map((t) => { const s = crear('span', QUIEN[t], `de-${t}`); s.prepend(crear('i')); return s; }));
      partes.push(crear('h4', 'Todas las mediciones, por fecha'), clave, ol);
    } else {
      const p = crear('p', 'Lo midió: ');
      p.append(enlace(m.quien, m.url), '.');
      partes.push(p);
    }
    const mas = Object.keys(geo.toxicos).filter((id) => id !== capa && ultima(e, id)?.fecha >= DERRAME && pasa(ultima(e, id), id));
    if (mas.length) {
      const p = crear('p', '', 'tambien');
      p.append('Aquí también se pasa: ', ...mas.map((id) => {
        const b = crear('button', `${geo.toxicos[id].nombre} ${cifra(veces(ultima(e, id), id))}×`);
        b.type = 'button'; b.dataset.capa = id;
        return b;
      }));
      partes.push(p);
    }
    caja.replaceChildren(...partes);
  });
}
// Canales de riego, para el mismo metal que se eligió en el mapa.
let canales = [];
const muestrasCanales = () => [...geo.canales, ...canales.map((c) => ({ quien: 'DGA', documento: `informe ${c.informe}`, ...c }))];
function canalesDe(id, d = '') {
  // De cada canal, la muestra más nueva, sea de la DGA o de ACHIPIA, y la del día anterior en que se midió.
  const porCanal = {};
  for (const m of muestrasCanales()) if (m[id] && m.fecha.startsWith(d)) (porCanal[m.nombre.toLowerCase()] ??= []).push(m);
  return Object.values(porCanal).map((todas) => {
    const [m, ...antes] = todas.sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    return { ...m, antes: antes.find((x) => x.fecha.slice(0, 10) !== m.fecha.slice(0, 10)) };
  }).sort((a, b) => veces(b, id) - veces(a, id));
}
function pintarCanales() {
  const id = capa === 'ph' ? 'manganeso' : capa;
  const nombre = geo.toxicos[id].nombre.toLowerCase();
  const lista = canalesDe(id);
  const n = lista.filter((m) => pasa(m, id)).length;
  $('#canales-texto').textContent = !lista.length ? `No hay mediciones de ${nombre} en los canales. Elige otro tóxico en el mapa.`
    : n ? `${n} de ${lista.length} canales tenían más ${nombre} que el máximo para riego en su última medición oficial.`
      : `Los ${lista.length} canales medidos estaban bajo el máximo de ${nombre} para riego en su última medición oficial.`;
  const tope = Math.max(1, ...lista.map((m) => veces(m, id)));
  $('#canales').replaceChildren(...lista.map((m) => {
    const pie = crear('small', `${fecha(m.fecha, false)}, `);
    pie.append(enlace(`${m.quien}, ${m.documento}`, m.url));
    if (m.antes) pie.append(`. El ${fecha(m.antes.fecha, false)}: ${pasa(m.antes, id) ? `${cifra(veces(m.antes, id))}×` : 'bajo'}`);
    return barra(m, id, tope, m.nombre, pie);
  }));
}
function pintarMetales(nuevos) {
  metales = nuevos ?? metales;
  pintarTodo();
}

// Línea de tiempo. La interacción sigue el patrón "Time Slider" de open-ui (ref. 1490070453).
const pista = $('#tiempo');
const rio = $('#tablero-rio');
function color(ph) {
  // Verde dentro de la norma (6,5 o más), rojo cuando se acidifica.
  const x = Math.min(1, Math.max(0, (6.5 - ph) / 1.2));
  const mezcla = [[31, 157, 91], [213, 43, 30]];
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
    if (tVisto !== t) { phVisto = ph; tVisto = t; if (capa === 'ph') { mapaRio.pintar(); pintarFrase(); } }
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
  // Si demora, primero se muestra la copia guardada, que lleva su propia fecha.
  const demora = ultimoDato ? 0 : setTimeout(async () => {
    const copia = await pedir('/respaldo.json').catch(() => null);
    if (copia && !ultimoDato) ponerRio(copia);
  }, 1200);
  let datos = await pedir('/api/rio?v=3').catch(() => ({}));
  clearTimeout(demora);
  if (!datos.lecturas || !datos.metales || !datos.canales) {
    // Lo que falte se completa con la copia guardada, que muestra su propia fecha.
    const copia = await pedir('/respaldo.json').catch(() => ({}));
    datos = { lecturas: datos.lecturas ?? copia.lecturas, metales: datos.metales ?? copia.metales, canales: datos.canales ?? copia.canales };
  }
  ponerRio(datos);
}
function ponerRio(datos) {
  if (datos.lecturas) { ultimoDato = datos.lecturas.at(-1)[0]; iniciarTiempo(datos.lecturas); latir(); }
  else $('#cuando').textContent = $('#pulso').textContent = 'No pudimos cargar las mediciones. Prueba de nuevo en unos minutos.';
  canales = datos.canales ?? canales;
  frutas.repintar();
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

// Soluciones: las publicadas en GitHub (sin "por-revisar") y las enviadas sin cuenta que ya se aprobaron.
const lista = document.querySelector('#lista-ideas');
function crear(tag, texto, clase) {
  const el = document.createElement(tag);
  if (texto) el.textContent = texto;
  if (clase) el.className = clase;
  return el;
}
const ESTADOS = [['lista', 'Lista'], ['en-marcha', 'En marcha'], ['en-estudio', 'En estudio']];
const ETAPAS = ['propuesta', 'en-estudio', 'en-marcha', 'lista'];
const tiene = (idea, etiqueta) => idea.labels.some((l) => l.name === etiqueta);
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
// Lo que la idea dice que necesita, si lo dice: "Buscamos", "Qué falta" o "Para discutir".
function necesita(texto) {
  const m = (texto ?? '').match(/\*\*(Buscamos|Qué falta|Para discutir):\*\*\s*([^\r\n]+)/);
  return m && [m[1], m[2].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*`]/g, '')];
}
// Un voto por navegador en cada idea.
const yaVotadas = () => { try { return JSON.parse(localStorage.getItem('votos')) ?? []; } catch { return []; } };
function botonVoto(idea) {
  const b = crear('button', '', 'voto');
  b.type = 'button';
  const pintar = (votado) => {
    b.textContent = `👍 ${idea.votos}`;
    b.setAttribute('aria-pressed', votado);
    b.setAttribute('aria-label', `Me gusta: ${idea.titulo}. ${idea.votos} votos`);
  };
  pintar(yaVotadas().includes(idea.id));
  b.addEventListener('click', async () => {
    if (b.getAttribute('aria-pressed') === 'true') return;
    b.disabled = true;
    try {
      const r = await fetch('/api/voto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: idea.id }) });
      if (!r.ok) throw new Error(r.status);
      idea.votos = idea.base + (await r.json()).total;
      try { localStorage.setItem('votos', JSON.stringify([...yaVotadas(), idea.id])); } catch { /* sin almacenamiento */ }
      pintar(true);
    } catch { /* se puede volver a intentar */ }
    b.disabled = false;
  });
  return b;
}
// Comentarios sin cuenta: se ven solo los aprobados.
function comentar(idea) {
  const d = crear('details', '', 'comentarios'), ul = crear('ul'), form = crear('form'), aviso = crear('p', '', 'chico');
  d.append(crear('summary', `💬 ${idea.comentarios.length || 'Comentar'}`), ul, form);
  ul.append(...idea.comentarios.map((t) => crear('li', t)));
  const campo = crear('textarea'), trampa = crear('input'), boton = crear('button', 'Enviar', 'boton');
  Object.assign(campo, { required: true, minLength: 4, maxLength: 3000, rows: 2, placeholder: 'Escribe un comentario', ariaLabel: `Comentar: ${idea.titulo}` });
  Object.assign(trampa, { name: 'web', hidden: true, tabIndex: -1, autocomplete: 'off' });
  aviso.setAttribute('role', 'status');
  aviso.textContent = 'Lo revisamos antes de publicarlo. No pongas datos personales.';
  form.append(campo, trampa, boton, aviso);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    boton.disabled = true;
    try {
      const r = await fetch('/api/aporte', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: 'comentario', sobre: idea.id, dato: campo.value, web: trampa.value }) });
      if (!r.ok) throw new Error(r.status);
      form.reset();
      aviso.textContent = '¡Gracias! Aparecerá cuando lo aprobemos.';
    } catch {
      aviso.textContent = 'No se pudo enviar. Inténtalo más tarde.';
    }
    boton.disabled = false;
  });
  return d;
}
function tarjeta(idea) {
  const [id, nombre] = idea.estado;
  const art = crear('article', '', 'idea');
  const h = crear('h3', idea.url ? '' : idea.titulo);
  if (idea.url) h.append(enlace(idea.titulo, idea.url));
  art.id = `idea-${idea.id}`;
  // En qué va: una parte de la barra por cada etapa cumplida.
  const etapa = crear('p', nombre, 'etapa'), barra = crear('span', '', 'avance');
  barra.setAttribute('aria-hidden', 'true');
  barra.append(...ETAPAS.map((_, n) => crear('i', '', n <= ETAPAS.indexOf(id) ? 'hecha' : '')));
  etapa.prepend(barra);
  if (idea.ayudan) etapa.append(crear('b', idea.ayudan === 1 ? '1 persona ayuda' : `${fmt(idea.ayudan)} personas ayudan`));
  const falta = necesita(idea.texto), pide = crear('p', '', 'pide');
  if (falta) pide.append(crear('strong', `${falta[0]}: `), falta[1]);
  const ayudar = crear('button', 'Puedo ayudar', 'boton');
  ayudar.type = 'button';
  ayudar.setAttribute('aria-label', `Puedo ayudar: ${idea.titulo}`);
  ayudar.addEventListener('click', () => ofrecer(idea));
  const acciones = crear('div', '', 'acciones-idea');
  acciones.append(ayudar, botonVoto(idea), comentar(idea));
  // Lo que necesita dice más que el resumen. La idea completa está en su título.
  art.append(h, falta ? pide : crear('p', resumen(idea.texto), 'resumen'), etapa, acciones);
  return art;
}
// "Puedo ayudar" abre un solo formulario, que sabe de qué idea se trata.
const ventana = $('#ayudar'), formAyuda = $('#form-ayuda');
function ofrecer(idea) {
  // Si se cambia de idea, el aviso de la anterior ya no corresponde.
  if (formAyuda.elements.sobre.value !== idea.id) formAyuda.querySelector('[role="status"]').textContent = '';
  formAyuda.elements.sobre.value = idea.id;
  $('#ayudar-idea').textContent = idea.titulo;
  ventana.showModal();
  $('#ayuda').focus();
}
for (const v of document.querySelectorAll('dialog')) {
  v.querySelector('.cerrar').addEventListener('click', () => v.close());
  v.addEventListener('click', (e) => { if (e.target === v) v.close(); });
  // Al cerrar se limpia la dirección, para que recargar no la abra de nuevo.
  v.addEventListener('close', () => { if (location.hash === `#${v.id}`) history.replaceState(null, '', location.pathname); });
}
async function deGitHub(ruta) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/${ruta}`);
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
const cuantos = (l) => (l.length === 100 ? '100 o más' : fmt(l.length));
async function deAqui(ruta) {
  const r = await fetch(ruta);
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
let publicadas = [];
// Los 👍 de otras personas se ven sin recargar la página.
setInterval(async () => {
  if (document.hidden || !publicadas.length) return;
  const { votos } = await deAqui(`/api/voto?ids=${publicadas.map((i) => i.id).join(',')}`).catch(() => ({}));
  if (!votos) return;
  for (const i of publicadas) {
    i.votos = Math.max(i.votos, i.base + (votos[i.id] ?? 0));
    const b = document.querySelector(`#idea-${i.id} .voto`);
    if (b) b.textContent = `👍 ${i.votos}`;
  }
}, 60000);
async function cargarIdeas() {
  const [github, propias] = await Promise.allSettled([deGitHub('issues?labels=idea&state=all&per_page=100'), deAqui('/api/ideas')]);
  if (github.status === 'rejected' && propias.status === 'rejected') {
    lista.replaceChildren(crear('p', 'No pudimos cargar las soluciones. Inténtalo más tarde.'));
    return;
  }
  const ideas = [
    ...(github.value ?? [])
      .filter((i) => !i.pull_request && !tiene(i, 'por-revisar') && (i.state === 'open' || (i.state_reason === 'completed' && tiene(i, 'lista'))))
      .map((i) => ({ id: `g${i.number}`, titulo: i.title, texto: i.body, estado: estado(i), url: i.html_url, enGitHub: i.comments, base: i.reactions?.['+1'] ?? 0 })),
    ...(propias.value?.ideas ?? []).map((i) => ({ ...i, estado: ESTADOS.find(([e]) => e === i.estado) ?? ['propuesta', 'Propuesta'], base: 0 })),
  ];
  const { votos = {} } = ideas.length ? await deAqui(`/api/voto?ids=${ideas.map((i) => i.id).join(',')}`).catch(() => ({})) : {};
  for (const i of ideas) {
    i.votos = i.base + (votos[i.id] ?? 0);
    i.comentarios = propias.value?.comentarios?.[i.id] ?? [];
    i.ayudan = propias.value?.ayudas?.[i.id] ?? 0;
  }
  ideas.sort((a, b) => b.votos - a.votos);
  publicadas = ideas;
  $('#n-ideas').textContent = cuantos(ideas);
  if (!ideas.length) return lista.replaceChildren(crear('p', 'Todavía no hay ideas publicadas. Escribe la primera.'));
  lista.replaceChildren(...ideas.map(tarjeta));
  // Primero dos filas; el resto se abre con un botón.
  const resto = [...lista.children].slice(8), todas = $('#ver-todas');
  resto.forEach((x) => { x.hidden = true; });
  todas.hidden = !resto.length;
  todas.textContent = `Ver las ${ideas.length} ideas`;
  todas.onclick = () => { resto.forEach((x) => { x.hidden = false; }); todas.hidden = true; resto[0].querySelector('a, button').focus(); };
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
// Envío de datos e ideas sin cuenta. Si falla, el texto se queda en el formulario.
for (const form of document.querySelectorAll('#form-dato, #form-idea, #form-ayuda, #form-producto')) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = form.querySelector('button'), aviso = form.querySelector('[role="status"]');
    boton.disabled = true;
    aviso.textContent = 'Enviando…';
    try {
      const r = await fetch('/api/aporte', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      if (!r.ok) throw new Error(r.status);
      form.reset();
      aviso.textContent = form === formAyuda ? '¡Gracias! Recibimos tu ofrecimiento.' : '¡Gracias! Lo vamos a revisar.';
    } catch {
      const d = new FormData(form), esIdea = d.get('tipo') === 'idea';
      const texto = [d.get('title'), d.get('que') ?? d.get('dato'), d.get('fuentes') || d.get('fuente') || d.get('contacto')].filter(Boolean).join('\n\n');
      const correo = crear('a', 'Mándalo por correo');
      correo.href = `mailto:contacto@rescataelmapocho.cl?subject=${esIdea ? 'Idea' : d.get('tipo') === 'ayuda' ? `Ayuda%20en%20${d.get('sobre')}` : 'Dato'}%20para%20el%20Mapocho&body=${encodeURIComponent(texto)}`;
      aviso.replaceChildren('No se pudo enviar desde aquí. ', correo, ': tu texto ya va escrito.');
    }
    boton.disabled = false;
  });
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
// Frutas y verduras: de qué región llegó cada una a los mercados mayoristas, según ODEPA.
const DIBUJO = { Cereza: '🍒', Palta: '🥑', Lechuga: '🥬', Tomate: '🍅', Limón: '🍋', Nectarín: '🍑', Cebolla: '🧅', Pimiento: '🫑', Manzana: '🍎', Naranja: '🍊', Frutilla: '🍓', Repollo: '🥬', Papa: '🥔', Plátano: '🍌', Sandía: '🍉', Piña: '🍍', Durazno: '🍑', Brócoli: '🥦', Choclo: '🌽', Arándano: '🫐', Ajo: '🧄', Coliflor: '🥦', Mango: '🥭', Zanahoria: '🥕', Ají: '🌶️', Damasco: '🍑', Mandarina: '🍊', Melón: '🍈', Uva: '🍇', Pepino: '🥒', Pera: '🍐', Berenjena: '🍆', Kiwi: '🥝', Pomelo: '🍊', Coco: '🥥', Camote: '🍠', Zapallo: '🎃', Arveja: '🫛' };
const PLAZAS = { Santiago: [-33.478, -70.69], Arica: [-18.48, -70.31], 'La Serena': [-29.91, -71.25], Ovalle: [-30.6, -71.2], 'La Calera': [-32.79, -71.2], Talca: [-35.43, -71.65], Chillán: [-36.61, -72.1], Concepción: [-36.82, -73.04], Temuco: [-38.74, -72.6], 'Puerto Montt': [-41.47, -72.94] };
// Países que se alcanzan a dibujar. De los demás se dice solo el nombre.
const PAISES = { Perú: [-12, -76], Ecuador: [-1.5, -79], Bolivia: [-17, -65], Brasil: [-15, -50], Colombia: [4, -74], Argentina: [-34.6, -66] };
const frutas = (() => {
  const caja = figura.querySelector('.lienzo'), cartel = $('#ficha-fruta'), camino = $('#camino');
  let datos, zonas, mercado = 'Santiago', elegida = 'Lechuga', zonaVista = '', mapa, capas, cargando, rutas = [], camiones = [], cabe, vias, cestas, grupos = [], conCosechas = true, puesto = false, viaje = false, enLista = false;
  const lugares = (o) => (o.detalle.length ? o.detalle : ['']).map((d) => ({ lugar: d, nombre: d ? `${d}, ${o.region}` : o.region, zona: zonas[`${o.region}/${d}`] ?? zonas[o.region], tipo: o.tipo }));
  // El centro del pedazo más grande de cada zona.
  const centro = (zona) => {
    const a = zona[0]; let s = 0, y = 0, x = 0;
    for (let i = 0; i < a.length; i++) {
      const [p, q] = [a[i], a[(i + 1) % a.length]], c = p[1] * q[0] - q[1] * p[0];
      s += c; y += (p[0] + q[0]) * c; x += (p[1] + q[1]) * c;
    }
    return [y / (3 * s), x / (3 * s)];
  };
  // Una curva suave desde el origen hasta el mercado.
  const curva = (a, b, n) => {
    // Se curva hacia el mar, cada camino un poco distinto, para que no se monten.
    const c = (.24 - .1 * n) * Math.sign(b[0] - a[0] || 1);
    const m = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * c, (a[1] + b[1]) / 2 - (b[0] - a[0]) * c];
    return Array.from({ length: 501 }, (_, i) => { const t = i / 500; return [0, 1].map((n) => (1 - t) ** 2 * a[n] + 2 * t * (1 - t) * m[n] + t * t * b[n]); });
  };
  const dibujar = () => {
    const x = datos?.mercados[mercado]?.[elegida];
    if (!mapa || !zonas) return;
    capas.clearLayers();
    rutas = [];
    const plaza = PLAZAS[mercado];
    cabe = L.latLngBounds([plaza]);
    for (const o of x?.de ?? []) {
      if (o.tipo === 'importado') {
        const c = PAISES[o.region];
        if (c) { rutas.push({ trazo: curva(c, plaza, rutas.length), nombre: o.region, nivel: 'fuera' }); cabe.extend(c); }
        continue;
      }
      // Un camino por región, desde el medio de las zonas que informa ODEPA.
      const formas = lugares(o).filter((l) => l.zona), centros = formas.map((l) => centro(l.zona));
      for (const { zona, tipo, lugar: nombre } of formas) { L.polygon(zona, { pane: 'zonas', className: `zona ${tipo} z-${zonaVerdura(tipo, nombre).nivel}`, weight: 2, interactive: false }).addTo(capas); cabe.extend(L.latLngBounds(zona[0])); }
      // Si el mercado está dentro de la misma zona, no hay camino que dibujar.
      if (!formas.length || formas.some((l) => L.latLngBounds(l.zona[0]).contains(plaza))) continue;
      const c = [0, 1].map((n) => centros.reduce((t, p) => t + p[n], 0) / centros.length);
      rutas.push({ trazo: curva(c, plaza, rutas.length), nombre: o.tipo === 'rm' && o.detalle.length ? o.detalle.join(' y ') : o.region, nivel: peorZona(zonasDe({ de: [o] })) });
    }
    for (const [m, en] of Object.entries(PLAZAS)) {
      L.marker(en, { title: `Mercados de ${m}`, zIndexOffset: m === mercado ? 300 : 0, icon: L.divIcon({ html: `<i></i><b>${m === 'Santiago' ? 'Mercados' : m}</b>`, className: `plaza${m === mercado ? ' elegida' : ''}`, iconSize: null }) })
        .on('click', () => { mercado = m; verModo('frutas'); pintar(); }).addTo(capas);
    }
    trazar();
  };
  // Dibuja la parte de cada camino que se alcanza a ver. Lo que viene de lejos entra por el borde del mapa, con un letrero que dice de dónde.
  const trazar = () => {
    vias.clearLayers();
    letreros = [];
    camiones = [];
    hechos = {};
    if (!puesto) return mapaRio.moverAgua();
    const t = mapa.getSize(), orilla = !angosto() && ventanaGrande() ? 400 : 8;
    const seVe = (p) => p.x > orilla && p.x < t.x - 8 && p.y > 6 && p.y < t.y - 6;
    rutas.forEach(({ trazo, nombre, nivel }, k) => {
      const enCaja = trazo.map((p) => mapa.latLngToContainerPoint(p));
      let b = enCaja.length - 1;
      while (b >= 0 && !seVe(enCaja[b])) b--;
      let a = b;
      while (a > 0 && seVe(enCaja[a - 1])) a--;
      if (b - a < 3) return;
      const tramo = trazo.slice(a, b + 1);
      // Un caminito: borde blanco, asfalto y la línea del medio.
      for (const [clase, weight] of [['orilla', 12], ['asfalto', 8.5], ['linea', 1.6]]) L.polyline(tramo, { pane: 'vias', className: `via ${clase}`, weight, interactive: false, smoothFactor: .5 }).addTo(vias);
      // El letrero busca después, a lo largo de su camino, un lugar donde no tape nada.
      const letrero = L.marker(trazo[a], { icon: L.divIcon({ html: '<b></b>', className: `letrero z-${nivel}`, iconSize: null }), title: `${elegida}, ${nombre}. ${ZONAS[nivel]}` }).on('click', () => verFruta(elegida)).addTo(vias);
      letrero.getElement().firstChild.textContent = `${DIBUJO[elegida] ?? '🌿'} ${nombre}`;
      letreros.push({ marca: letrero, sitios: enCaja.slice(a, b + 1).filter((_, i) => i % 3 === 0) });
      estacionar(tramo, k);
    });
    mapaRio.moverAgua();
    acomodar();
  };
  // Verduras por zona: en cada lugar que informa ODEPA, una cesta con lo que sale de ahí. Lo de lejos se junta al norte y al sur.
  const juntar = () => {
    const g = {};
    const sumar = (clave, nombre, en, producto, de) => { ((g[clave] ??= { clave, nombre, en, zona: zonaVerdura(en ? 'rm' : 'chile', clave === 'rm' ? '' : nombre), productos: {} }).productos[producto] ??= []).push(de); };
    for (const [producto, x] of Object.entries(datos.mercados[mercado] ?? {})) for (const o of x.de) {
      if (o.tipo === 'importado') { sumar('norte', 'Del norte y otros países', null, producto, o.region); continue; }
      for (const d of o.detalle.length ? o.detalle : ['']) {
        const zona = zonas[`${o.region}/${d}`] ?? zonas[o.region];
        if (!zona) continue;
        const c = centro(zona), de = d ? `${d}, ${o.region}` : o.region;
        if (o.tipo === 'rm' && !d) sumar('rm', 'Región Metropolitana', [-33.76, -70.47], producto, 'sin comuna informada');
        else if (o.tipo === 'rm') sumar(de, d, c, producto, '');
        else if (c[0] > -33.4) sumar('norte', 'Del norte y otros países', null, producto, de);
        else sumar('sur', 'Del sur', null, producto, de);
      }
    }
    grupos = Object.values(g);
  };
  // En el panel, qué significa el color. Solo los que están en el mapa.
  const clave = () => {
    const ul = crear('ul', '', 'claves');
    ul.append(...PEOR.filter((n) => grupos.some((g) => g.zona.nivel === n)).map((n) => crear('li', ZONAS[n], `z-${n}`)));
    $('#clave-verduras').replaceChildren(crear('b', 'Verduras, según su zona'), ul);
    $('#clave-verduras').hidden = !conCosechas;
  };
  const tejer = () => {
    cestas.clearLayers();
    clave();
    for (const g of grupos) {
      const lista = Object.keys(g.productos), dibujos = [...new Set(lista.map((p) => DIBUJO[p] ?? '🌿'))].slice(0, angosto() ? 2 : 3);
      g.marca = L.marker(g.en ?? PLAZAS.Santiago, { title: `Verduras y frutas: ${g.nombre}. ${ZONAS[g.zona.nivel]}`, icon: L.divIcon({ html: '<b><span></span><small></small></b>', className: `cesta z-${g.zona.nivel}${g.clave === zonaVista && modo === 'frutas' ? ' elegida' : ''}`, iconSize: null }), zIndexOffset: 200 })
        .on('click', () => verZona(g.clave)).addTo(cestas);
      const [arriba, abajo] = g.marca.getElement().querySelectorAll('span,small');
      arriba.textContent = `${dibujos.join('')}${lista.length > dibujos.length ? ` +${lista.length - dibujos.length}` : ''}`;
      abajo.textContent = angosto() && g.clave === 'norte' ? 'Del norte' : angosto() && g.clave === 'rm' ? 'Metropolitana' : g.nombre;
    }
    acomodar();
  };
  // Pone letreros y cestas donde no tapen los números, las fotos ni a los demás. Se prueba cerca de su lugar y se queda con el sitio más libre.
  let turno = 0, letreros = [];
  const acomodar = () => { if (!mapa) return; cancelAnimationFrame(turno); turno = requestAnimationFrame(ordenar); };
  const ordenar = () => {
    const base = caja.getBoundingClientRect(), t = mapa.getSize(), libre = margenes();
    const enBase = (e) => { const x = e.getBoundingClientRect(); return { x: x.left - base.left, y: x.top - base.top, w: x.width, h: x.height }; };
    const ocupado = [...figura.querySelectorAll('.marca-mapa.rio span,.marca-mapa.elegida b,.marca-mapa.vida span,.rotulo b,.marca-mina b,.plaza.elegida b,.leaflet-control'), ...document.querySelectorAll('.titulo-mapa,.columna,.abrir,.clave-mapa')].map(enBase).filter((x) => x.w > 0);
    for (const e of geo.estaciones) { const p = mapa.latLngToContainerPoint(e.en); ocupado.push({ x: p.x - 9, y: p.y - 9, w: 18, h: 18 }); }
    const cruce = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
    const poner = (marca, sitios, obligado) => {
      const e = marca.getElement();
      if (!e) return;
      e.style.visibility = '';
      const { width: w, height: h } = e.firstChild.getBoundingClientRect();
      let mejor, menos = Infinity;
      for (const p of sitios) {
        const x = Math.max(w / 2 + 5, Math.min(t.x - w / 2 - 5, p.x)), y = Math.max(h / 2 + 5, Math.min(t.y - h / 2 - 5, p.y));
        const yo = { x: x - w / 2 - 3, y: y - h / 2 - 3, w: w + 6, h: h + 6 };
        const tapa = ocupado.reduce((s, o) => s + cruce(yo, o), 0);
        if (tapa < menos) { menos = tapa; mejor = { yo, x, y }; }
        if (!tapa) break;
      }
      // Un letrero sin espacio no se muestra: la ficha ya dice de dónde viene.
      if (!mejor || (menos > 0 && !obligado)) { e.style.visibility = 'hidden'; return; }
      ocupado.push(mejor.yo);
      marca.setLatLng(mapa.containerPointToLatLng([mejor.x, mejor.y]));
    };
    const cerca = (p, lejos) => [p, ...Array.from({ length: 6 }, (_, r) => Array.from({ length: 12 }, (_, k) => ({ x: p.x + Math.cos(k * Math.PI / 6) * (r + 1) * lejos / 6, y: p.y + Math.sin(k * Math.PI / 6) * (r + 1) * lejos / 6 }))).flat()];
    const fila = (y, paso) => Array.from({ length: 60 }, (_, i) => ({ x: t.x * (.6 + (i % 2 ? 1 : -1) * Math.ceil((i % 15) / 2) * .055), y: y + paso * Math.floor(i / 15) }));
    if (conCosechas) for (const g of [...grupos].sort((a, b) => Boolean(a.en) - Boolean(b.en))) {
      if (!g.marca) continue;
      const p = g.en && mapa.latLngToContainerPoint(g.en);
      const seVe = !p || (p.x > 0 && p.y > 0 && p.x < t.x && p.y < t.y);
      if (!seVe || viaje) { const e = g.marca.getElement(); if (e) e.style.visibility = 'hidden'; continue; }
      poner(g.marca, p ? cerca(p, angosto() ? 60 : 90) : fila(g.clave === 'norte' ? libre.paddingTopLeft[1] - 18 : t.y - libre.paddingBottomRight[1] + 14, g.clave === 'norte' ? 22 : -22), true);
    }
    for (const l of letreros) poner(l.marca, l.sitios, false);
  };
  // Los camiones salen de la zona, siguen el caminito y llegan al mercado con la fruta en la carga.
  const estacionar = (tramo, r) => {
    const p = tramo.map((x) => mapa.latLngToLayerPoint(x)), hasta = [0];
    for (let i = 1; i < p.length; i++) hasta.push(hasta[i - 1] + p[i].distanceTo(p[i - 1]));
    const largo = hasta.at(-1), n = largo < 45 ? 0 : Math.min(angosto() ? 1 : 2, Math.ceil(largo / 260));
    for (let k = 0; k < n; k++) camiones.push({ p, hasta, largo, d: largo * ((k + .45 + r * .37) / n % 1) });
  };
  // El camión se dibuja una sola vez con su fruta, mirando a cada lado, y después solo se copia: así el mapa sigue liviano.
  const ANCHO = 54, ALTO = 36;
  let hechos = {};
  const dibujo = (izquierda) => {
    const clave = `${elegida} ${izquierda}`;
    if (hechos[clave]) return hechos[clave];
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = ANCHO * 2; c.height = ALTO * 2;
    x.scale(2, 2);
    if (izquierda) { x.translate(ANCHO, 0); x.scale(-1, 1); }
    const forma = (color, trazo) => { x.fillStyle = color; x.fill(new Path2D(trazo)); };
    x.shadowColor = '#0a1f4d66'; x.shadowBlur = 4; x.shadowOffsetY = 2;
    forma('#d52b1e', 'M33 11h8.500l7.500 7.500V28H33z');
    forma('#0a1f4d', 'M6 3h26a3 3 0 0 1 3 3v20a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z');
    x.shadowColor = 'transparent';
    forma('#fff', 'M6 5h26a1 1 0 0 1 1 1v20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM36.500 14h4l4 4.500h-8z');
    forma('#0a1f4d', 'M9 29a4 4 0 1 0 8 0a4 4 0 1 0-8 0zM36 29a4 4 0 1 0 8 0a4 4 0 1 0-8 0z');
    x.setTransform(2, 0, 0, 2, 0, 0);
    x.font = '17px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(DIBUJO[elegida] ?? '🌿', izquierda ? ANCHO - 19 : 19, 17);
    return (hechos[clave] = c);
  };
  const andar = (s) => { for (const c of camiones) c.d = (c.d + 38 * s) % c.largo; };
  const pintarCamiones = (ctx, origen) => {
    const e = angosto() ? .8 : 1;
    for (const c of camiones) {
      let i = 1;
      while (i < c.hasta.length - 1 && c.hasta[i] < c.d) i++;
      const [a, b] = [c.p[i - 1], c.p[i]], t = (c.d - c.hasta[i - 1]) / (c.hasta[i] - c.hasta[i - 1] || 1);
      ctx.globalAlpha = Math.max(0, Math.min(1, c.d / 18, (c.largo - c.d) / 18));
      ctx.drawImage(dibujo(b.x < a.x), a.x + (b.x - a.x) * t - origen.x - ANCHO * e / 2, a.y + (b.y - a.y) * t - origen.y - ALTO * e * .72, ANCHO * e, ALTO * e);
    }
    ctx.globalAlpha = 1;
  };
  const mostrar = (ver) => {
    if (!mapa) {
      if (!ver) return;
      mapa = mapaL;
      for (const [n, z] of [['zonas', 330], ['vias', 380]]) mapa.createPane(n).style.zIndex = z;
      capas = L.layerGroup();
      vias = L.layerGroup();
      cestas = L.layerGroup().addTo(mapa);
      mapa.on('moveend', trazar);
      mapa.on('zoomend', () => caja.classList.toggle('muy-lejos', mapa.getZoom() < 7.5));
    }
    puesto = ver;
    for (const c of [capas, vias]) if (ver) c.addTo(mapa); else c.remove();
    trazar();
  };
  // El mapa se queda en el Mapocho. Con un botón se aleja para ver el recorrido completo.
  const alejar = () => {
    viaje = true;
    mapa.setMaxBounds(null);
    mapa.setMinZoom(3);
    mapa.fitBounds(cabe.pad(.02).extend(L.latLngBounds(trazado)), { ...margenes(), animate: false });
  };
  const volver = () => {
    if (!viaje) return;
    viaje = false;
    if (mercado !== 'Santiago') { mercado = 'Santiago'; pintar(); }
    mapaRio.verTodo(false);
    mapa.setMinZoom(8);
    mapa.setMaxBounds(L.latLngBounds([...trazado, ...geo.maipo]).pad(1.3));
    if (datos) ficha();
  };
  const boton = (texto, alTocar, clase) => { const b = crear('button', texto, clase); b.type = 'button'; b.addEventListener('click', alTocar); return b; };
  // Los mercados de otras ciudades quedan lejos del Mapocho: solo ahí se aleja el mapa al elegirlos.
  const elegirMercado = () => {
    const l = crear('label', 'Mercados de ', 'mercado'), s = crear('select');
    s.append(...Object.keys(datos.mercados).map((m) => crear('option', m)));
    s.value = mercado;
    s.addEventListener('change', () => { mercado = s.value; pintar(); cartel.querySelector('.mercado select')?.focus({ preventScroll: true }); });
    l.append(s);
    return l;
  };
  const ficha = () => {
    if (!datos) return;
    const g = grupos.find((x) => x.clave === zonaVista);
    if (g) return fichaZona(g);
    if (enLista) return fichaLista();
    if (!elegida) return cartel.replaceChildren(crear('h3', 'Frutas y verduras'), crear('p', 'Elige una en "Camino de" o toca una zona del mapa para ver qué sale de ahí.'), elegirMercado());
    const x = datos.mercados[mercado][elegida], titulo = crear('h3', `${DIBUJO[elegida] ?? '🌿'} ${elegida}`);
    if (!x) return cartel.replaceChildren(titulo, crear('p', `No llegó en el último mes a los mercados de ${mercado}.`), elegirMercado());
    const ul = crear('ul');
    ul.append(...x.de.map((o) => {
      const li = crear('li', o.region, o.tipo), nota = o.tipo === 'importado' ? 'Importado' : o.detalle.join(' y ');
      if (nota) li.append(' ', crear('small', nota));
      const n = peorZona(zonasDe({ de: [o] }));
      li.classList.add(`z-${n}`);
      li.append(crear('small', ZONAS[n], 'su-zona'));
      return li;
    }));
    const suyas = zonasDe(x), peor = peorZona(suyas), malas = suyas.filter((z) => z.nivel === peor);
    // Si llega de varias zonas así, se explican juntas.
    const todo = (k) => [...new Set(malas.flatMap((z) => z[k] ?? []))];
    // Si todo viene de la misma región del mercado, no hay camino que dibujar.
    const cerca = !rutas.length && x.de.every((o) => o.tipo !== 'importado') ? [crear('p', `Llega desde la misma región donde están los mercados de ${mercado}.`)] : [];
    cartel.replaceChildren(titulo, ul, ...cerca, crear('p', x.fecha === datos.hasta ? `Llegó el ${fecha(x.fecha)}` : `Llegó por última vez el ${fecha(x.fecha)}`, 'chico'));
    if (peor !== 'fuera') cartel.append(explicarZona({ ...malas[0], donde: todo('donde'), canales: todo('canales'), ultima: todo('ultima').sort().at(-1) }));
    if (elegida === 'Lechuga') {
      const p = crear('p', 'Salud analizó 12 muestras de lechuga: una tuvo más cobre de lo esperado. La venta quedó restringida solo para ese predio. ', 'chico');
      p.append(enlace('Ministerio de Salud', MINSAL), '.');
      cartel.append(p);
    }
    // Lo que parte fuera del mapa se puede ver completo.
    if (viaje || rutas.length) cartel.append(boton(viaje ? 'Volver al Mapocho' : 'Ver el recorrido completo', () => {
      if (viaje) volver(); else { alejar(); ficha(); }
      cartel.querySelector('.recorrido')?.focus({ preventScroll: true });
    }, 'recorrido'));
    cartel.append(elegirMercado(), boton('Ver todas las verduras y frutas', () => abrirLista(), 'recorrido'));
  };
  const fichaZona = (g) => {
    const ul = crear('ul', '', 'productos');
    ul.append(...Object.entries(g.productos).sort(([a], [b]) => a.localeCompare(b, 'es')).map(([p, de]) => {
      const li = crear('li'), b = boton(`${DIBUJO[p] ?? '🌿'} ${p}`, () => verFruta(p));
      if (!g.en) b.append(' ', crear('small', [...new Set(de)].join('; ')));
      li.append(b);
      return li;
    }));
    const nota = g.clave === 'rm' ? 'ODEPA solo dice que vienen de la región, sin la comuna. Toca una para ver su camino.' : 'Esto llegó desde aquí a los mercados en los últimos 30 días. Toca una para ver su camino.';
    cartel.replaceChildren(crear('h3', g.nombre), explicarZona(g.zona), crear('p', nota, 'chico'), ul);
  };
  // Todo lo que llegó a los mercados, para elegir con un toque.
  const fichaLista = () => {
    const aqui = datos.mercados[mercado], todas = Object.keys(aqui).sort((a, b) => a.localeCompare(b, 'es'));
    const partes = PEOR.flatMap((n) => {
      const suyas = todas.filter((p) => peorZona(zonasDe(aqui[p])) === n);
      if (!suyas.length) return [];
      const ul = crear('ul', '', 'productos todas');
      ul.append(...suyas.map((p) => {
        const li = crear('li'), b = boton(`${DIBUJO[p] ?? '🌿'} ${p}`, () => { verFruta(p); carta.scrollTop = 0; });
        b.setAttribute('aria-pressed', p === elegida);
        li.append(b);
        return li;
      }));
      return [crear('h4', n === 'posible' ? 'Puede venir de una zona posiblemente contaminada' : n === 'nose' ? 'No se sabe de qué comuna viene' : ZONAS[n], `z-${n}`), ul];
    });
    cartel.replaceChildren(crear('h3', 'Verduras y frutas'), crear('p', 'Toca una para ver de dónde viene. Se ordenan por zona: no significa que la verdura esté contaminada.', 'chico'), ...partes, elegirMercado());
  };
  // Al llegar las comunas o muestras nuevas de los canales, se repinta solo si alguna zona cambió. No mueve el mapa.
  let firma = '';
  const repintar = () => {
    if (!datos || !zonas || !mapa) return;
    const nueva = JSON.stringify([...Object.keys(PROVINCIAS), ...comunas.map((c) => c.nombre)].map((n) => zonaVerdura('rm', n)));
    if (nueva === firma) return;
    firma = nueva;
    juntar();
    dibujar();
    if (conCosechas) tejer();
    ficha();
  };
  const abrirLista = () => { enLista = true; zonaVista = ''; ponerCapa('verduras', true); verModo('frutas'); if (mapa && datos && zonas) tejer(); ficha(); carta.scrollTop = 0; };
  const verFruta = (p) => { ponerCapa('verduras', true); enLista = false; elegida = p; zonaVista = ''; verModo('frutas'); pintar(); };
  const verZona = (k) => { enLista = false; zonaVista = k; verModo('frutas'); tejer(); ficha(); cartel.scrollTop = 0; };
  const verCosechas = (ver) => { conCosechas = ver; $('#clave-verduras').hidden = !ver; if (!mapa) return; if (ver) cestas.addTo(mapa); else cestas.remove(); if (ver) tejer(); else acomodar(); };
  const pintar = () => {
    if (!datos) return;
    const productos = Object.keys(datos.mercados[mercado]).sort((a, b) => a.localeCompare(b, 'es'));
    const opcion = (p, texto) => { const o = crear('option', texto); o.value = p; return o; };
    camino.replaceChildren(opcion('', 'Ninguno'), ...productos.map((p) => opcion(p, `${DIBUJO[p] ?? '🌿'} ${p}`)));
    if (elegida && !productos.includes(elegida)) camino.append(opcion(elegida, `${DIBUJO[elegida] ?? '🌿'} ${elegida}`));
    camino.value = elegida;
    if (!mapa || !zonas) return;
    juntar();
    dibujar();
    if (mercado !== 'Santiago') alejar(); else volver();
    if (conCosechas) tejer();
    ficha();
  };
  const cargar = async () => {
    if (datos || cargando) return;
    cargando = true;
    [datos, zonas] = await Promise.all([pedir('/api/frutas').catch(() => pedir('/frutas.json')).catch(() => null), pedir('/zonas.json').catch(() => ({}))]);
    cargando = false;
    if (!datos) { camino.options[0].textContent = 'No se pudo cargar'; cartel.replaceChildren(crear('p', 'No se pudieron cargar las frutas y verduras. Recarga la página para intentar de nuevo.')); return; }
    $('#frutas-fuente').replaceChildren(enlace(`boletín de ODEPA del ${fecha(datos.hasta)}`, datos.boletin), ', Ministerio de Agricultura');
    pintar();
  };
  camino.addEventListener('change', () => verFruta(camino.value));
  return { cargar, mostrar, repintar, acomodar, verCosechas, abrirLista, lista: () => enLista && !zonaVista, andar, pintarCamiones, camiones: () => camiones, volver, alejado: () => viaje };
})();
cargarIdeas();
cargarCambios();
contarVisita();
leyenda($('#leyenda-vida'), 'vida');
verCapa('cobre');
mapaRio.elegir(1, false);
mapaVida.elegir(2, false);
verGrupo('todos');
latir();
cargarRio();
abrirDesdeEnlace();
setInterval(() => { if (!document.hidden) cargarRio(); }, 6e5);
setInterval(latir, 6e4);
