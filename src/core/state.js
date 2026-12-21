import { MAX_DUPES, unpackGear, unpackSave, unpackUnits } from "../../shared/profileCodec.js";
import { getProfile } from "./api.js";
import { idbDelete, idbGet, idbSet } from "./idb.js";
import { emptyDraft } from "../screens/squad/squadState.js";

export const state = {
  user: null,
  roster: [],
  byUuid: new Map(),
  weapons: [],                   // armas (manifest_weapon.json), orden alfabetico
  weaponByUuid: new Map(),
  unipart: new Map(),            // uuid del material -> { uuid, name, ... } (manifest_unipart.json)
  calc: null,                    // datos de manifest/light_catalog.json en el repo de backup (stats)
  profiles: new Map(),           // id de usuario (texto) -> { units, gear, save, join, edit } ya leidos
  ownedBy: new Map(),            // id de usuario (texto) -> { uuid: dupes } (lo que usa el editor de squads)
  names: new Map(),              // id de usuario (texto) -> username (para mostrar "@nombre")
  meta: new Map(),               // id de usuario (texto) -> { updatedAt } del ultimo perfil cargado
  draft: emptyDraft(4),          // la build en curso: sobrevive mientras la Activity sigue abierta
};

// Navegacion minima: main.js registra las pantallas y cada una llama go("nombre", ...args).
export const routes = {};
export const go = (name, ...args) => routes[name](...args);

const OWN_KEY = "profile:self";
const OWN_TTL_MS = 2 * 60 * 1000;

function storeProfile(id, raw) {
  const profile = { units: unpackUnits(raw.unit), gear: unpackGear(raw.gear), save: unpackSave(raw.save), join: Number(raw.join) || 0, edit: Number(raw.edit) || 0, avatar: raw.avatar || null };
  if (raw.username) state.names.set(id, raw.username);
  state.meta.set(id, { updatedAt: profile.edit });
  state.profiles.set(id, profile);
  state.ownedBy.set(id, Object.fromEntries(Object.entries(profile.units).map(([uuid, unit]) => [uuid, unit.dupes])));
  return profile;
}

/** Quita la copia local del perfil propio (al borrarlo o al vaciar la cache). */
export async function forgetOwnProfile() {
  await idbDelete(OWN_KEY);
}

/** Perfil completo de un usuario: { units: {uuid: {dupes, potential}}, gear: {uuid: {level, stage, amp, dupes}}, save: {...}, join, edit }.
 *  Sin id: el tuyo. Se pide una vez; ``force`` vuelve a pedirlo.
 *  El propio se reutiliza 2 minutos desde IndexedDB para no repetir GET /api/profile. Si la red falla, se usa esa copia.
 *  Guardar sigue yendo a Turso: la copia local no sustituye al perfil compartido con el bot. */
export async function loadProfile(userId, force = false) {
  const id = String(userId ?? state.user.id);
  const mine = id === String(state.user?.id);
  if (!force && state.profiles.has(id)) return state.profiles.get(id);

  if (mine && !force) {
    const cached = await idbGet(OWN_KEY);
    if (cached?.raw && Date.now() - cached.at < OWN_TTL_MS) return storeProfile(id, cached.raw);
  }

  try {
    // Tu propio perfil se pide sin id: asi nunca sale de una copia en cache del CDN (los de otros jugadores si pueden).
    const raw = await getProfile(mine ? undefined : id);
    if (mine) await idbSet(OWN_KEY, { at: Date.now(), raw });
    return storeProfile(id, raw);
  } catch (error) {
    if (mine) {
      const cached = await idbGet(OWN_KEY);
      if (cached?.raw) return storeProfile(id, cached.raw);
    }
    throw error;
  }
}

/** Personajes de un usuario ({uuid: dupes}). Sin id: el tuyo. */
export async function loadOwned(userId, force = false) {
  await loadProfile(userId, force);
  return state.ownedBy.get(String(userId ?? state.user.id));
}

/** Orden alfabetico por nombre (y luego por prefijo): asi se listan todas las cuadriculas. */
export function sortRoster(list) {
  const cmp = (a, b) => String(a).localeCompare(String(b), "en", { sensitivity: "base", numeric: true });
  return [...list].sort((a, b) => cmp(a.name, b.name) || cmp(a.prefix, b.prefix) || a.uuid - b.uuid);
}

// ---- color del prefijo: segun el PRIMER elemento de la unidad (o, si no tiene, su primer tipo de daño) (tabla editable en public/prefix_colors.json)
export const DEFAULT_DAMAGE_COLORS = {
  water: "#73716b", lightning: "#cdb800", wind: "#42932c", ice: "#29a4cd",
  fire: "#a52131", pierce: "#5d8299", blunt: "#8c5921", slash: "#73716b",
};
let damageColors = { ...DEFAULT_DAMAGE_COLORS };

/** Lee /prefix_colors.json ({ "damage_colors": { "fire": "#a52131", ... } }). Si falta o esta roto se usan los de siempre. */
export async function loadPrefixColors() {
  try {
    const reply = await fetch("/prefix_colors.json");
    const json = await reply.json();
    const custom = json && typeof json.damage_colors === "object" ? json.damage_colors : {};
    for (const [kind, color] of Object.entries(custom)) {
      if (/^#[0-9a-f]{3,8}$/i.test(String(color).trim())) damageColors[String(kind).trim().toLowerCase()] = String(color).trim();
    }
  } catch { /* se quedan los de siempre */ }
}

/** Color del prefijo de una unidad: el del primer `element` conocido y, si no, el del primer `damage_type`; si no tiene, ``fallback`` (o null). */
export function charColor(char, fallback = null) {
  for (const kind of [...(char?.element || []), ...(char?.damage_type || [])]) {
    const color = damageColors[String(kind).trim().toLowerCase()];
    if (color) return color;
  }
  return fallback;
}

export const charName = (char) => `${char.prefix} ${char.name}`.trim();

/** Datos del tooltip. ``owned`` = mapa de la cuenta, o null si no hay cuenta de referencia. */
export function unitInfo(char, owned) {
  if (!char) return null;
  const info = { title: char.name, sub: char.prefix, subColor: charColor(char) };
  if (owned) {
    const dupes = owned[char.uuid];
    if (dupes === undefined) info.line = "Not unlocked";
    else info.stars = { have: dupes, max: MAX_DUPES };
  }
  return info;
}
