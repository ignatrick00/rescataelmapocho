const REPO = '{{REPO_API}}';

// Recorrido del río
const botones = [...document.querySelectorAll('.estaciones button')];
const paneles = [...document.querySelectorAll('.panel')];
function elegir(i) {
  botones.forEach((b, n) => b.setAttribute('aria-pressed', n === i));
  paneles.forEach((p, n) => { p.hidden = n !== i; });
}
botones.forEach((b, i) => b.addEventListener('click', () => elegir(i)));
document.querySelector('.paneles').setAttribute('aria-live', 'polite');
elegir(0);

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
cargarIdeas();
