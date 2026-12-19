// GET /api/manifest en Cloudflare: sirve el archivo estatico /manifest.json (generado con ``npm run build:manifest``).
// En Vercel la funcion api/manifest.js bajaba y recortaba ~20 MB de JSON en cada fallo de cache; en Cloudflare Free una funcion tiene
// 10 ms de CPU y esa tarea no cabe, asi que el recorte se hace antes (en el build) y aqui solo se entrega.
// Si el archivo no existe responde 502 y la Activity descarga los manifiestos completos como antes.
export async function onRequestGet({ request, env }) {
  try {
    const reply = await env.ASSETS.fetch(new URL("/manifest.json", request.url));
    // Un archivo que no existe devuelve index.html (la Activity es una SPA): solo vale una respuesta JSON.
    if (!reply.ok || !/json/i.test(reply.headers.get("content-type") || "")) throw new Error(`manifest.json: ${reply.status}`);
    return new Response(reply.body, { status: 200, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: "No se pudo leer el manifiesto" }), { status: 502, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  }
}
