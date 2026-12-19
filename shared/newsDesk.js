// Lectura del escritorio de noticias. Puro: lo usa el cliente y, como respaldo, api/news-desk.js.
import { gameOfflineSince, whenOffline } from "./gameOffline.js";

const HOSTS = new Set(["asset.kj8-thegame.com", "pbs.twimg.com", "video.twimg.com"]);

export const safeUrl = (value) => {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && !url.username && !url.password && HOSTS.has(url.hostname) ? url.href : "";
  } catch { return ""; }
};

export function slidesFrom(last) {
  const list = last?.news_list;
  const entries = Array.isArray(list) ? list.map((value, index) => [String(index), value]) : Object.entries(list || {});
  // Juego caido (game_offline): solo se muestra tweet_latest.
  const values = whenOffline(entries, gameOfflineSince(last)).map(([, value]) => value);
  return values.slice(0, 12).flatMap((item, index) => {
    const text = String(item?.text || "").replace(/\s+/g, " ").trim();
    const url = String(item?.http || item?.url || "");
    const media = safeUrl(item?.icon) || safeUrl(item?.article_logo);
    const raw = Number(item?.item_expire ?? item?.expire ?? 0);
    const expire = raw > 1e12 ? Math.floor(raw / 1000) : raw;
    if (!text || !/^https:\/\//i.test(url) || (expire && expire <= Date.now() / 1000)) return [];
    const video = !!media && (/video\.twimg\.com/i.test(media) || /\.(mp4|webm|m4v|ogg)(?:\?|$)/i.test(media));
    return [{ id: String(item.entry ?? index), text, url, media, video, expire }];
  });
}

export function summaries(index, last) {
  const expiryById = new Map(Object.values(last?.news_list || {}).map((item) => [String(item?.entry ?? ""), Number(item?.item_expire ?? item?.expire ?? 0)]));
  const list = (Array.isArray(index?.articles) ? index.articles : []).flatMap((item) => {
    const id = String(item?.id ?? "");
    const title = String(item?.title ?? "").replace(/\s+/g, " ").trim();
    if (!/^\d{1,12}$/.test(id) || !title) return [];
    const color = /^[\da-f]{6}$/i.test(String(item.color || "")) ? item.color.toLowerCase() : "43d7d7";
    return [{ id, title, type: String(item.type || "news"), color, posted: Number(item.posted) || 0, expire: expiryById.get(id) || 0, logo: safeUrl(item.logo) }];
  });
  // Mas recientes primero (fecha de lanzamiento); a igualdad, el id mas alto.
  return list.sort((a, b) => b.posted - a.posted || Number(b.id) - Number(a.id));
}

const decode = (value) => value.replace(/&/g, "&").replace(/"/g, '"').replace(/&#39;|'/g, "'").replace(/</g, "<").replace(/>/g, ">");

export function articleFrom(html, id) {
  const start = String(html || "").indexOf(`<article class="sheet" id="n-${id}"`);
  if (start < 0) return null;
  const end = html.indexOf("</article>", start);
  if (end < 0) return null;
  const block = html.slice(start, end);
  const title = /<h1>([\s\S]*?)<\/h1>/i.exec(block)?.[1] || "Article";
  const category = /<p class="cat">([^<]*)<\/p>/i.exec(block)?.[1] || "news";
  const official = /<a class="btn official" href="([^"]*)"/i.exec(block)?.[1] || "";
  const body = /<div class="body">([\s\S]*?)<\/div>\s*<p class="pager">/i.exec(block)?.[1] || "";
  const link = decode(official);
  return {
    id,
    title: decode(title.replace(/<[^>]*>/g, "")).trim(),
    category: decode(category),
    official: /^https:\/\//i.test(link) ? link : "",
    body,
  };
}

export function deskFrom(last, index) {
  return {
    slides: slidesFrom(last),
    articles: summaries(index, last),
    updated: String(index?.__date || ""),
    offline: gameOfflineSince(last),
  };
}
