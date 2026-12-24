// Likes sin cuenta, guardados en Abacus igual que las visitas. El navegador evita votar dos veces;
// no frena a quien quiera hacer trampa, así que el número es referencial.
const ESPACIO = `rescataelmapocho/${process.env.VERCEL_ENV === 'production' ? 'voto' : 'voto-prueba'}`;
const VALIDO = /^[gp]\d{1,6}$/;

async function contador(accion, id) {
  const r = await fetch(`https://abacus.jasoncameron.dev/${accion}/${ESPACIO}-${id}`, { signal: AbortSignal.timeout(5000) });
  if (r.status === 404) return 0;
  if (!r.ok) throw new Error(r.status);
  return (await r.json()).value;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'POST') {
    const id = String(req.body?.id);
    if (!VALIDO.test(id)) return res.status(400).json({ error: 'Idea desconocida' });
    try {
      return res.status(200).json({ total: await contador('hit', id) });
    } catch {
      return res.status(502).json({ error: 'No pudimos guardar tu voto' });
    }
  }
  if (req.method !== 'GET') return res.status(405).json({ error: 'Usa GET o POST' });
  const ids = String(req.query?.ids ?? '').split(',').filter((id) => VALIDO.test(id)).slice(0, 100);
  const votos = await Promise.all(ids.map(async (id) => [id, await contador('get', id).catch(() => 0)]));
  res.status(200).json({ votos: Object.fromEntries(votos) });
}
