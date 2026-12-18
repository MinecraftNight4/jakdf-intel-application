// Datos publicos del repositorio de respaldo (lista de unidades, calendario, creditos, cambios) e imagenes de unidades.
// Dentro de la Activity Discord bloquea los dominios externos (CSP): hay que declarar "URL Mappings" en el Developer Portal
//   /gh  -> raw.githubusercontent.com        /cdn -> cdn.jsdelivr.net
//   /tw  -> pbs.twimg.com                    /kj8 -> asset.kj8-thegame.com     (imagenes de noticias y del calendario)
//   /pfp -> avatar-cyan.vercel.app                                              (fotos de perfil, API de terceros)
// y las peticiones pasan por /.proxy/<prefijo>/... Fuera de Discord (navegador normal) se usa la URL directa.
import { parseCharacters, parseUniparts, parseWeapons } from "../../shared/manifestParse.js";
export { parseCharacters, parseUniparts, parseWeapons };

export const RAW = "https://raw.githubusercontent.com/MinecraftNight4/jakdf-backup-data/refs/heads/main";
export const CDN = "https://cdn.jsdelivr.net/gh/MinecraftNight4/jakdf-backup-data@HEAD";

const MAPPINGS = {
  "raw.githubusercontent.com": "/gh",
  "cdn.jsdelivr.net": "/cdn",
  "pbs.twimg.com": "/tw",
  "asset.kj8-thegame.com": "/kj8",
  "avatar-cyan.vercel.app": "/pfp",
};

/** ¿Se esta ejecutando dentro del iframe de Discord? (Discord anade ``frame_id`` a la URL). */
export const inDiscord = () => typeof location !== "undefined" && new URLSearchParams(location.search).has("frame_id");

/** Reescribe la URL para que pase por el proxy de Discord cuando hace falta. */
export function remote(url, inside = inDiscord()) {
  if (!inside) return url;
  try {
    const u = new URL(url);
    const prefix = MAPPINGS[u.host];
    return prefix ? `/.proxy${prefix}${u.pathname}${u.search}` : url;
  } catch { return url; }
}

let imageVersion = 0;                                   // sube al vaciar la cache: las imagenes se piden de nuevo (?v=N)
export const bustImages = () => { imageVersion = Date.now(); };
/** Icono de un personaje (``character``), arma (``weapon``) o uniparte (``unipart``): ``asset/<tipo>/<entry_uuid>.png``. */
export const assetUrl = (kind, uuid) => remote(`${CDN}/assets/${kind}/${encodeURIComponent(uuid)}.png${imageVersion ? `?v=${imageVersion}` : ""}`);
export const unitImageUrl = (uuid) => assetUrl("characters", uuid);
export const weaponImageUrl = (uuid) => assetUrl("weapons", uuid);
export const unipartImageUrl = (uuid) => assetUrl("uniparts", uuid);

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

async function getManifestJson(primary, legacy) {
  try { return await getJson(primary); }
  catch { return getJson(legacy); }
}
// Los manifiestos completos pesan ~20 MB (casi todo ``stats``) y la Activity usa una fraccion de KB de ellos. Por eso se piden
// ya recortados a /api/manifest (lo baja y recorta el servidor, y el CDN de Vercel lo cachea). Si esa ruta falla
// (``vite dev``, caida, datos vacios) se descargan directamente como antes.
let inflight = null;
function slimManifest() {
  if (inflight) return inflight;                       // roster, armas y uniparts salen de UNA sola peticion
  const p = fetch("/api/manifest", { cache: "no-cache" })
    .then((reply) => { if (!reply.ok) throw new Error(`manifest: error ${reply.status}`); return reply.json(); })
    .then((json) => {
      if (!Array.isArray(json?.characters) || !json.characters.length || !Array.isArray(json.weapons) || !Array.isArray(json.uniparts)) throw new Error("manifest: respuesta invalida");
      return json;
    });
  inflight = p;
  const clear = () => { if (inflight === p) inflight = null; };
  p.then(clear, clear);
  return p;
}
async function manifestPart(part, direct) {
  try { return (await slimManifest())[part]; }
  catch { return direct(); }
}
export const fetchRoster = () => manifestPart("characters", async () => parseCharacters(await getManifestJson("manifest/manifest_characters.json", "manifest/manifest_character.json")));
export const fetchWeapons = () => manifestPart("weapons", async () => parseWeapons(await getManifestJson("manifest/manifest_weapons.json", "manifest/manifest_weapon.json")));
export const fetchUniparts = () => manifestPart("uniparts", async () => parseUniparts(await getManifestJson("manifest/manifest_uniparts.json", "manifest/manifest_unipart.json")));
export const fetchCalendar = () => getJson("date.json");
export const fetchCredit = () => getText("app_credit.txt");
export const fetchChangelog = () => getText("app_changelog.txt");
export const fetchLast = () => getJson("last.json");
