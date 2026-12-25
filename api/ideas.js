// Ideas enviadas sin cuenta que ya aprobaste: las del repositorio privado con la etiqueta "publicada".
// Sin esa etiqueta no sale nada de ahí.
const ESTADOS = ['en-estudio', 'en-marcha', 'lista'];
// El texto se guardó con sangrado; si lo reescribiste a mano, se muestra tal cual.
const texto = (body = '') => (body.match(/^\*\*(?:Idea|Comentario)\*\*\n\n((?: {4}.*(?:\n|$))+)/)?.[1].replace(/^ {4}/gm, '') ?? body).trim();

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Usa GET' });
  const { APORTES_REPO: repo, APORTES_TOKEN: token } = process.env;
  if (!repo || !token) return res.status(200).json({ ideas: [] });
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/issues?labels=publicada&state=all&per_page=100`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'rescataelmapocho' },
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(r.status);
    const publicadas = (await r.json())
      .filter((i) => i.labels.some((l) => l.name === 'publicada'))
      .filter((i) => i.state === 'open' || i.state_reason === 'completed');
    // Los comentarios aprobados, del más antiguo al más nuevo, agrupados por idea.
    const comentarios = {};
    for (const i of [...publicadas].sort((a, b) => a.number - b.number)) {
      const sobre = i.title.match(/^Comentario en ([gp]\d+): /)?.[1];
      if (sobre) (comentarios[sobre] ??= []).push(texto(i.body?.replace(/\r\n/g, '\n')));
    }
    // De quienes ofrecen ayuda sale solo cuántos aprobaste en cada idea: ni su mensaje ni su contacto.
    const ayudas = {};
    for (const i of publicadas) {
      const sobre = i.title.match(/^Ayuda en ([gp]\d+): /)?.[1];
      if (sobre) ayudas[sobre] = (ayudas[sobre] ?? 0) + 1;
    }
    const ideas = publicadas
      .filter((i) => i.title.startsWith('Idea: '))
      .map((i) => ({
        id: `p${i.number}`,
        titulo: i.title.slice(6),
        texto: texto(i.body?.replace(/\r\n/g, '\n')),
        estado: i.state === 'closed' ? 'lista' : ESTADOS.find((e) => i.labels.some((l) => l.name === e)) ?? 'propuesta',
      }));
    res.setHeader('Cache-Control', 'public, s-maxage=60');
    res.status(200).json({ ideas, comentarios, ayudas });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'No pudimos cargar las ideas' });
  }
}
