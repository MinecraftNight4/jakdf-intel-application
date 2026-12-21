// Datos publicos del repositorio de respaldo (calendario, creditos, cambios, noticias) e imagenes de unidades.
// Dentro de la Activity Discord bloquea los dominios externos (CSP): hay que declarar "URL Mappings" en el Developer Portal
//   /gh  -> raw.githubusercontent.com        /cdn -> cdn.jsdelivr.net
//   /tw  -> pbs.twimg.com                    /kj8 -> asset.kj8-thegame.com
//   /tv  -> video.twimg.com                  /pfp -> avatar-cyan.vercel.app
// y las peticiones pasan por /.proxy/<prefijo>/... Fuera de Discord (navegador normal) se usa la URL directa.
// El catalogo de nombres (/manifest.json) se hornea en el build. El calculador es manifest/calc.json
// del repo de datos: se baja al arrancar y se guarda en IndexedDB segun el checksum de version.json.
import { idbGet, idbSet } from "./idb.js";

export const RAW = "https://raw.githubusercontent.com/MinecraftNight4/jakdf-backup-data/refs/heads/main";
export const CDN = "https://cdn.jsdelivr.net/gh/MinecraftNight4/jakdf-backup-data@HEAD";

const MAPPINGS = {
  "raw.githubusercontent.com": "/gh",
  "cdn.jsdelivr.net": "/cdn",
  "pbs.twimg.com": "/tw",
  "video.twimg.com": "/tv",
  "asset.kj8-thegame.com": "/kj8",
  "avatar-cyan.vercel.app": "/pfp",
};

/** ¿Se esta ejecutando dentro del iframe de Discord? (Discord anade ``frame_id`` a la URL). */
export const inDiscord = () => typeof location !== "undefined" && new URLSearchParams(location.search).has("frame_id");

/** Reescribe la URL para que pase por el proxy de Discord cuando hace falta. */
export function remote(url, inside = inDiscord()) {
  if (!inside) return url;
  try {
    const parsed = new URL(url);
    const prefix = MAPPINGS[parsed.host];
    return prefix ? `/.proxy${prefix}${parsed.pathname}${parsed.search}` : url;
  } catch { return url; }
}

let imageVersion = 0;                                   // sube al vaciar la cache: las imagenes se piden de nuevo (?v=N)
export const bustImages = () => { imageVersion = Date.now(); };
/** Fuentes del icono de un personaje, arma o uniparte, en orden. La primera es la copia que viaja en el build
 *  (public/units, ver scripts/fetch-images.mjs); jsDelivr y GitHub quedan solo para iconos que aun no esten en ella. */
export function assetSources(kind, uuid) {
  const file = `${kind}/${encodeURIComponent(uuid)}.png`;
  return [
    `/units/${file}${imageVersion ? `?v=${imageVersion}` : ""}`,
    remote(`${CDN}/assets/${file}`),             // sin ?v=: cada URL nueva se salta la cache del CDN
    remote(`${RAW}/assets/${file}`),
  ];
}
/** Carga en ``img`` la primera fuente que funcione; si fallan todas llama a ``onFail``. */
export function withFallback(img, sources, onFail) {
  let next = 0;
  img.addEventListener("error", () => {
    if (next < sources.length) img.src = sources[next++];
    else onFail();
  });
  img.src = sources[next++];
  return img;
}

const buildId = () => (typeof __APP_BUILD__ === "undefined" ? "dev" : __APP_BUILD__);

async function getJson(path) {
  const reply = await fetch(remote(`${RAW}/${path}`), { cache: "no-cache" });
  if (!reply.ok) throw new Error(`${path}: error ${reply.status}`);
  return reply.json();
}
async function getText(path) {
  const reply = await fetch(remote(`${RAW}/${path}`), { cache: "no-cache" });
  if (!reply.ok) throw new Error(`${path}: error ${reply.status}`);
  return reply.text();
}

let versionInflight = null;
let versionAt = 0;
/** Checksums publicados en version.json. Se relee como mucho cada minuto; si aun no existe, null. */
export function fetchVersion() {
  if (versionInflight && Date.now() - versionAt < 60_000) return versionInflight;
  versionAt = Date.now();
  versionInflight = getJson("version.json").catch(() => null);
  return versionInflight;
}

const memory = new Map();

async function fetchPublic(path, asText) {
  if (memory.has(path)) return memory.get(path);
  const version = await fetchVersion();
  const sum = version?.files?.[path] || "";
  if (sum) {
    const hit = await idbGet(`pub:${path}`);
    if (hit?.sum === sum && hit.body != null) { memory.set(path, hit.body); return hit.body; }
  }
  const body = asText ? await getText(path) : await getJson(path);
  memory.set(path, body);
  if (sum) await idbSet(`pub:${path}`, { sum, body, at: Date.now() });
  return body;
}

/** JSON publico del repo de datos. Si version.json no cambio, se usa la copia local. */
export const fetchPublicJson = (path) => fetchPublic(path, false);
/** Texto publico (bulletin.html, creditos). Misma regla de checksum. */
export const fetchPublicText = (path) => fetchPublic(path, true);

async function fetchFresh(path, asText) {
  try {
    const body = asText ? await getText(path) : await getJson(path);
    memory.set(path, body);
    await idbSet(`pub:${path}`, { body, at: Date.now() });
    return body;
  } catch (error) {
    if (memory.has(path)) return memory.get(path);
    const hit = await idbGet(`pub:${path}`);
    if (hit?.body != null) return hit.body;
    throw error;
  }
}

/** Archivo estatico de esta misma app (/manifest.json), cacheado por build. */
export async function fetchStaticJson(url, cacheKey) {
  const version = buildId();
  const hit = await idbGet(cacheKey);
  if (hit?.version === version && hit.body) return hit.body;
  const reply = await fetch(url, { cache: "no-cache" });
  if (!reply.ok) {
    if (hit?.body) return hit.body;
    throw new Error(`${url}: error ${reply.status}`);
  }
  const body = await reply.json();
  await idbSet(cacheKey, { version, body, at: Date.now() });
  return body;
}

let inflight = null;
function slimManifest() {
  if (inflight) return inflight;
  const pending = fetchStaticJson("/manifest.json", "static:manifest").then((json) => {
    if (!Array.isArray(json?.characters) || !json.characters.length || !Array.isArray(json.weapons) || !Array.isArray(json.uniparts)) throw new Error("manifest: respuesta invalida");
    return json;
  });
  inflight = pending;
  const clear = () => { if (inflight === pending) inflight = null; };
  pending.then(clear, clear);
  return pending;
}

export const fetchRoster = async () => (await slimManifest()).characters;
export const fetchWeapons = async () => (await slimManifest()).weapons;
export const fetchUniparts = async () => (await slimManifest()).uniparts;
// last.json y date.json se piden siempre: el aviso de juego caido y el calendario no pueden quedarse en un checksum viejo.
// Si la red falla, se usa la ultima copia local.
export const fetchCalendar = () => fetchFresh("date.json", false);
export const fetchCredit = () => fetchFresh("app_credit.txt", true);
export const fetchChangelog = () => fetchFresh("app_changelog.txt", true);
export const fetchLast = () => fetchFresh("last.json", false);

/** Olvida la copia en memoria (Clear cache). IndexedDB se vacia aparte. */
export function resetDataCache() {
  memory.clear();
  versionInflight = null;
  versionAt = 0;
  inflight = null;
}
