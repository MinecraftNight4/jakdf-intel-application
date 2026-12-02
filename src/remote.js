// Datos publicos del repositorio de respaldo (lista de unidades, calendario, creditos, cambios) e imagenes de unidades.
// Dentro de la Activity Discord bloquea los dominios externos (CSP): hay que declarar "URL Mappings" en el Developer Portal
//   /gh  -> raw.githubusercontent.com        /cdn -> cdn.jsdelivr.net
// y las peticiones pasan por /.proxy/<prefijo>/... Fuera de Discord (navegador normal) se usa la URL directa.
export const RAW = "https://raw.githubusercontent.com/MinecraftNight4/jakdf-backup-data/refs/heads/main";
export const CDN = "https://cdn.jsdelivr.net/gh/MinecraftNight4/jakdf-backup-data@HEAD";

const MAPPINGS = { "raw.githubusercontent.com": "/gh", "cdn.jsdelivr.net": "/cdn" };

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
export const unitImageUrl = (uuid) => remote(`${CDN}/roster_unit/${encodeURIComponent(uuid)}.png${imageVersion ? `?v=${imageVersion}` : ""}`);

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

/** Lista de unidades: [{ uuid, name, prefix, rarity, role, damage_type, element }]. */
export async function fetchRoster() {
  const json = await getJson("roster_unit.json");
  const list = Array.isArray(json) ? json : json.characters || json.units || [];
  return list.map((c) => ({
    uuid: c.uuid,
    name: c.full_name ?? c.name ?? "",
    prefix: c.prev_name ?? c.prefix ?? "",
    rarity: c.rarity ?? null,
    role: c.role ?? null,
    damage_type: c.damage_type ?? [],
    element: c.element ?? [],
  }));
}
export const fetchCalendar = () => getJson("date.json");
export const fetchCredit = () => getText("app_credit.txt");
export const fetchChangelog = () => getText("app_changelog.txt");
export const fetchLast = () => getJson("last.json");
