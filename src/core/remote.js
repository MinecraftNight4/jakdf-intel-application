// Datos publicos del repositorio de respaldo (lista de unidades, calendario, creditos, cambios) e imagenes de unidades.
// Dentro de la Activity Discord bloquea los dominios externos (CSP): hay que declarar "URL Mappings" en el Developer Portal
//   /gh  -> raw.githubusercontent.com        /cdn -> cdn.jsdelivr.net
//   /tw  -> pbs.twimg.com                    /kj8 -> asset.kj8-thegame.com     (imagenes de noticias y del calendario)
//   /pfp -> avatar-cyan.vercel.app                                              (fotos de perfil, API de terceros)
// y las peticiones pasan por /.proxy/<prefijo>/... Fuera de Discord (navegador normal) se usa la URL directa.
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

/** Personajes (``manifest/manifest_character.json``): [{ uuid, name, prefix, rarity, damage_type, element }].
 *  name = char_name_base (Kafka Hibino), prefix = char_name_pref (The Man Who Became a Kaiju). */
export function parseCharacters(json) {
  const list = Array.isArray(json?.characters) ? json.characters : Object.values(json?.characters || {});
  return list.map((c) => ({
    uuid: c.entry_uuid,
    name: c.char_name_base ?? "",
    prefix: c.char_name_pref ?? "",
    rarity: c.entry_tier ?? null,
    damage_type: c.comb_damg_type ?? [],
    element: c.comb_damg_elem ?? [],
    character_rule: c.character_rule ?? [],
  })).filter((c) => Number.isInteger(c.uuid));
}
/** Armas (``manifest_weapon.json``): [{ uuid, name, base, type, tier }]. */
export function parseWeapons(json) {
  const list = Array.isArray(json?.weapons) ? json.weapons : Object.values(json?.weapons || {});
  return list.map((w) => ({ uuid: w.entry_uuid, name: w.gear_name_full ?? "", base: w.gear_name_base ?? "", type: w.gear_name_type ?? "", tier: w.entry_tier ?? null }))
    .filter((w) => Number.isInteger(w.uuid));
}
/** Uniparts: usa unipart_material para la lista; unipart_data conserva la tabla completa para cálculos externos. */
export function parseUniparts(json) {
  const list = Array.isArray(json) ? json : Array.isArray(json?.unipart_material) ? json.unipart_material : [];
  return list.map((p) => ({ uuid: p.entry_uuid, name: p.part_name_full ?? "", base: p.part_name_base ?? "", type: p.part_name_pref ?? "", tier: p.entry_tier ?? null }))
    .filter((p) => Number.isInteger(p.uuid));
}
async function getManifestJson(primary, legacy) {
  try { return await getJson(primary); }
  catch { return getJson(legacy); }
}
export const fetchRoster = async () => parseCharacters(await getManifestJson("manifest/manifest_characters.json", "manifest/manifest_character.json"));
export const fetchWeapons = async () => parseWeapons(await getManifestJson("manifest/manifest_weapons.json", "manifest/manifest_weapon.json"));
export const fetchUniparts = async () => parseUniparts(await getManifestJson("manifest/manifest_uniparts.json", "manifest/manifest_unipart.json"));
export const fetchCalendar = () => getJson("date.json");
export const fetchCredit = () => getText("app_credit.txt");
export const fetchChangelog = () => getText("app_changelog.txt");
export const fetchLast = () => getJson("last.json");
