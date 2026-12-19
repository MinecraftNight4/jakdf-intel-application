// GET /api/manifest -> 307 /manifest.json
// Antes, en Vercel, esta funcion descargaba y recortaba ~20 MB en cada fallo de cache.
// El catalogo ya es un archivo estatico (npm run build:manifest). El cliente nuevo pide /manifest.json directo.
// El redirect queda para un bundle viejo que todavia llame a /api/manifest.
export default function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).json({ error: "Method not allowed" });
  }
  res.setHeader("Location", "/manifest.json");
  res.setHeader("Cache-Control", "public, max-age=300");
  return res.status(307).end();
}
