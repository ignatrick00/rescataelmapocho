import { obtener } from '../lib/rio.js';

export default async function handler(req, res) {
  const { datos, fallas } = await obtener();
  const completo = Object.keys(fallas).length === 0;
  // Se guarda 10 minutos en Vercel para no cargar los sitios oficiales con cada visita.
  // Si alguna fuente falló, se reintenta al minuto.
  res.setHeader('Cache-Control', `public, max-age=60, s-maxage=${completo ? 600 : 60}, stale-while-revalidate=3600`);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).json({ ...datos, fallas });
}
