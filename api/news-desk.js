// Feed consolidado para el escritorio de noticias.
import { gameOfflineSince, whenOffline } from "../shared/gameOffline.js";
const ROOT = "https://raw.githubusercontent.com/MinecraftNight4/jakdf-backup-data/refs/heads/main";
const HOSTS = new Set(["asset.kj8-thegame.com", "pbs.twimg.com", "video.twimg.com"]);
const cache = new Map();
const safeUrl = (value) => {
  try { const u = new URL(String(value || "")); return u.protocol === "https:" && !u.username && !u.password && HOSTS.has(u.hostname) ? u.href : ""; }
  catch { return ""; }
};
async function get(path, textMode = false) {
  const old = cache.get(path);
  if (old && Date.now() - old.at < 60_000) return old.value;
  const r = await fetch(`${ROOT}/${path}`, { signal: AbortSignal.timeout(12_000) });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  const value = textMode ? await r.text() : await r.json();
  cache.set(path, { at: Date.now(), value });
  return value;
}
export function slidesFrom(last) {
  const list = last?.news_list;
  const entries = Array.isArray(list) ? list.map((v, i) => [String(i), v]) : Object.entries(list || {});
  // Juego caido (game_offline): solo se muestra tweet_latest
  const values = whenOffline(entries, gameOfflineSince(last)).map(([, v]) => v);
  return values.slice(0, 12).flatMap((item, i) => {
    const text = String(item?.text || "").replace(/\s+/g, " ").trim();
    const url = String(item?.http || item?.url || "");
    const media = safeUrl(item?.icon) || safeUrl(item?.article_logo);
    const raw = Number(item?.item_expire ?? item?.expire ?? 0);
    const expire = raw > 1e12 ? Math.floor(raw / 1000) : raw;
    if (!text || !/^https:\/\//i.test(url) || (expire && expire <= Date.now()/1000)) return [];
    const video = !!media && (/video\.twimg\.com/i.test(media) || /\.(mp4|webm|m4v|ogg)(?:\?|$)/i.test(media));
    return [{ id: String(item.entry ?? i), text, url, media, video, expire }];
  });
}
function summaries(index, last) {
  const expiryById = new Map(Object.values(last?.news_list || {}).map((item) => [String(item?.entry ?? ""), Number(item?.item_expire ?? item?.expire ?? 0)]));
  const list = (Array.isArray(index?.articles) ? index.articles : []).flatMap((item) => {
    const id = String(item?.id ?? ""), title = String(item?.title ?? "").replace(/\s+/g, " ").trim();
    if (!/^\d{1,12}$/.test(id) || !title) return [];
    const color = /^[\da-f]{6}$/i.test(String(item.color || "")) ? item.color.toLowerCase() : "43d7d7";
    return [{ id, title, type: String(item.type || "news"), color, posted: Number(item.posted) || 0, expire: expiryById.get(id) || 0, logo: safeUrl(item.logo) }];
  });
  // Mas recientes primero (fecha de lanzamiento); a igualdad, el id mas alto (articulo mas nuevo)
  return list.sort((a, b) => b.posted - a.posted || Number(b.id) - Number(a.id));
}
function articleFrom(html, id) {
  const start = html.indexOf(`<article class="sheet" id="n-${id}"`);
  if (start < 0) return null;
  const end = html.indexOf("</article>", start);
  if (end < 0) return null;
  const block = html.slice(start, end);
  const title = /<h1>([\s\S]*?)<\/h1>/i.exec(block)?.[1] || "Article";
  const category = /<p class="cat">([^<]*)<\/p>/i.exec(block)?.[1] || "news";
  const official = /<a class="btn official" href="([^"]*)"/i.exec(block)?.[1] || "";
  const body = /<div class="body">([\s\S]*?)<\/div>\s*<p class="pager">/i.exec(block)?.[1] || "";
  const decode = (s) => s.replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">");
  return { id, title: decode(title.replace(/<[^>]*>/g,"")).trim(), category: decode(category), official: /^https:\/\//i.test(decode(official)) ? decode(official) : "", body };
}
export default async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow","GET"); return res.status(405).json({error:"Method not allowed"}); }
  try {
    const id = String(req.query?.article || "");
    if (id) {
      if (!/^\d{1,12}$/.test(id)) return res.status(400).json({error:"Invalid article id"});
      const [html, index] = await Promise.all([get("news/bulletin.html", true), get("news/index.json")]);
      const article = articleFrom(html, id);
      if (!article) return res.status(404).json({error:"Article not found"});
      const summary = summaries(index, null).find((item) => item.id === id);
      article.posted = summary?.posted || 0;
      res.setHeader("Cache-Control","public, s-maxage=300, stale-while-revalidate=900");
      return res.status(200).json({article});
    }
    const [last, index] = await Promise.all([get("last.json"), get("news/index.json")]);
    res.setHeader("Cache-Control","public, s-maxage=120, stale-while-revalidate=600");
    return res.status(200).json({slides:slidesFrom(last), articles:summaries(index), updated:String(index?.__date || ""), offline:gameOfflineSince(last)});
  } catch (error) {
    console.error("news desk:", error);
    res.setHeader("Cache-Control","no-store");
    return res.status(502).json({error:"No se pudo cargar el escritorio de noticias"});
  }
}
