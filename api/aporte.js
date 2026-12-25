// Recibe un dato o una idea sin pedir cuenta y lo deja en un repositorio privado, para revisarlo antes de publicar.
// Necesita APORTES_REPO (dueño/nombre, privado) y APORTES_TOKEN (solo permiso "Issues" en ese repositorio).
const limpiar = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
// Sangrado de cuatro espacios: GitHub lo muestra tal cual, sin menciones, imágenes ni formato.
const literal = (t) => t.split(/\r\n|\r|\n/).map((l) => `    ${l}`).join('\n');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usa POST' });
  if (!req.headers['content-type']?.startsWith('application/json')) return res.status(415).json({ error: 'Envía JSON' });
  const esIdea = req.body?.tipo === 'idea';
  const esComentario = req.body?.tipo === 'comentario';
  const esAyuda = req.body?.tipo === 'ayuda';
  const sobre = limpiar(req.body?.sobre, 8);
  if ((esComentario || esAyuda) && !/^[gp]\d{1,6}$/.test(sobre)) return res.status(400).json({ error: 'Idea desconocida' });
  // "web" es un campo invisible: si viene lleno, lo llenó un robot.
  if (req.body?.web) return res.status(200).json({ ok: true });
  const texto = limpiar(esIdea ? req.body?.que : req.body?.dato, 3000);
  const fuente = limpiar(esIdea ? req.body?.fuentes : req.body?.fuente, 500);
  // El contacto de quien ofrece ayuda queda solo en el repositorio privado. Nunca se publica.
  const contacto = limpiar(req.body?.contacto, 120);
  const titulo = limpiar(esIdea ? req.body?.title : texto, 120).replace(/\s+/g, ' ');
  if (texto.length < (esComentario || esAyuda ? 4 : 10) || !titulo) return res.status(400).json({ error: 'Cuéntanos un poco más' });
  const { APORTES_REPO: repo, APORTES_TOKEN: token } = process.env;
  if (!repo || !token) return res.status(503).json({ error: 'El envío no está disponible' });
  try {
    const r = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'rescataelmapocho' },
      body: JSON.stringify({
        title: esAyuda ? `Ayuda en ${sobre}: ${titulo.slice(0, 60)}` : esComentario ? `Comentario en ${sobre}: ${titulo.slice(0, 60)}` : esIdea ? `Idea: ${titulo}` : `Dato: ${titulo.slice(0, 70)}`,
        body: esAyuda
          ? `**Ayuda**\n\n${literal(texto)}\n\n**Contacto**\n\n${literal(contacto || 'No dejó')}`
          : esComentario
          ? `**Comentario**\n\n${literal(texto)}`
          : `**${esIdea ? 'Idea' : 'Dato'}**\n\n${literal(texto)}\n\n**Fuente**\n\n${literal(fuente || 'Sin fuente')}`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error(r.status);
    res.status(200).json({ ok: true });
  } catch {
    res.status(502).json({ error: 'No pudimos guardar tu aporte' });
  }
}
