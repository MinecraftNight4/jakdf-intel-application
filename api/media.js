// Proxy de imágenes y vídeo; admite solicitudes Range para la reproducción de MP4.
const HOSTS = new Set(["asset.kj8-thegame.com", "pbs.twimg.com", "video.twimg.com"]);
export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.setHeader("Allow","GET, HEAD"); return res.status(405).end(); }
  let url;
  try { url = new URL(String(req.query?.u || "")); } catch { return res.status(400).end("Bad URL"); }
  if (url.protocol !== "https:" || url.username || url.password || !HOSTS.has(url.hostname)) return res.status(403).end("Forbidden");
  try {
    const headers = {"user-agent":"Mozilla/5.0 JAKDF-Intel"};
    if (req.headers.range) headers.range = req.headers.range;
    const upstream = await fetch(url, {headers, signal:AbortSignal.timeout(25_000)});
    if (!upstream.ok && upstream.status !== 206) return res.status(upstream.status === 404 ? 404 : 502).end();
    res.setHeader("Content-Type", upstream.headers.get("content-type") || (url.hostname === "video.twimg.com" ? "video/mp4" : "application/octet-stream"));
    res.setHeader("Cache-Control","public, max-age=300");
    res.setHeader("Accept-Ranges","bytes");
    res.setHeader("X-Content-Type-Options","nosniff");
    for (const key of ["content-length","content-range"]) { const value=upstream.headers.get(key); if(value) res.setHeader(key,value); }
    res.status(upstream.status);
    if (req.method === "HEAD") return res.end();
    return res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) { console.error("media proxy:",error); return res.status(502).end("Media unavailable"); }
}
