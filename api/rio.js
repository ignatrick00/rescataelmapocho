import { obtener } from '../lib/rio.js';

export default async function handler(req, res) {
  try {
    const datos = await obtener();
    // Se guarda 10 minutos en Vercel para no cargar el sitio de origen con cada visita.
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=600, stale-while-revalidate=86400, stale-if-error=86400');
    res.status(200).json(datos);
  } catch (e) {
    console.error(e);
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'No pudimos leer la fuente de datos' });
  }
}
