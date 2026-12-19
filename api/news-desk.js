// Respaldo de servidor (Vercel). La Activity ya no llama aqui: lee el repo publico en el cliente.
// Se mantiene para no romper un bundle viejo y para los tests del feed.
import { articleFrom, deskFrom, slidesFrom, summaries } from "../shared/newsDesk.js";

export { articleFrom, deskFrom, slidesFrom, summaries };

const ROOT = "https://raw.githubusercontent.com/MinecraftNight4/jakdf-backup-data/refs/heads/main";
const cache = new Map();

async function get(path, textMode = false) {
  const old = cache.get(path);
  if (old && Date.now() - old.at < 60_000) return old.value;
  const reply = await fetch(`${ROOT}/${path}`, { signal: AbortSignal.timeout(12_000) });
  if (!reply.ok) throw new Error(`${path}: ${reply.status}`);
  const value = textMode ? await reply.text() : await reply.json();
  cache.set(path, { at: Date.now(), value });
  return value;
}

export default async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ error: "Method not allowed" }); }
  try {
    const id = String(req.query?.article || "");
    if (id) {
      if (!/^\d{1,12}$/.test(id)) return res.status(400).json({ error: "Invalid article id" });
      const [html, index] = await Promise.all([get("news/bulletin.html", true), get("news/index.json")]);
      const article = articleFrom(html, id);
      if (!article) return res.status(404).json({ error: "Article not found" });
      const summary = summaries(index, null).find((item) => item.id === id);
      article.posted = summary?.posted || 0;
      res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=900");
      return res.status(200).json({ article });
    }
    const [last, index] = await Promise.all([get("last.json"), get("news/index.json")]);
    res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=600");
    return res.status(200).json(deskFrom(last, index));
  } catch (error) {
    console.error("news desk:", error);
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "No se pudo cargar el escritorio de noticias" });
  }
}
