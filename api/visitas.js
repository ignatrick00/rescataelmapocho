// Contador público de visitas. No usa cookies ni guarda datos de quien visita: solo suma uno.
// El número vive en Abacus (https://github.com/JasonLovesDoggo/abacus) y se consulta desde aquí,
// así el navegador de la visita nunca se conecta con ese servicio.
const CLAVE = `rescataelmapocho/${process.env.VERCEL_ENV === 'production' ? 'visitas' : 'pruebas'}`;

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Usa GET o POST' });
  const suma = req.method === 'POST';
  try {
    const r = await fetch(`https://abacus.jasoncameron.dev/${suma ? 'hit' : 'get'}/${CLAVE}`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok && r.status !== 404) throw new Error(r.status);
    const total = r.status === 404 ? 0 : (await r.json()).value;
    if (!Number.isInteger(total)) throw new Error('respuesta inesperada');
    res.setHeader('Cache-Control', suma ? 'no-store' : 'public, s-maxage=60');
    res.status(200).json({ total });
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'El contador no responde' });
  }
}
