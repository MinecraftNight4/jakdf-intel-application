import { MAX_DUPES, unpack } from "../shared/profileCodec.js";
import { getProfile } from "./api.js";
import { emptyDraft } from "./squadState.js";

export const state = {
  user: null,
  roster: [],
  byUuid: new Map(),
  ownedBy: new Map(),            // id de usuario (texto) -> { uuid: dupes }
  names: new Map(),              // id de usuario (texto) -> username (para mostrar "@nombre")
  meta: new Map(),               // id de usuario (texto) -> { updatedAt } del ultimo perfil cargado
  draft: emptyDraft(4),          // la build en curso: sobrevive mientras la Activity sigue abierta
};

// Navegacion minima: main.js registra las pantallas y cada una llama go("nombre", ...args).
export const routes = {};
export const go = (name, ...args) => routes[name](...args);

/** Personajes de un usuario ({uuid: dupes}). Sin id: el tuyo. Se pide una vez; ``force`` vuelve a pedirlo. */
export async function loadOwned(userId, force = false) {
  const id = String(userId ?? state.user.id);
  if (!force && state.ownedBy.has(id)) return state.ownedBy.get(id);
  // Tu propio perfil se pide sin id: asi nunca sale de una copia en cache del CDN (los de otros jugadores si pueden).
  const profile = await getProfile(id === String(state.user.id) ? undefined : id);
  const owned = unpack(profile.data);
  if (profile.username) state.names.set(id, profile.username);
  state.meta.set(id, { updatedAt: Number(profile.updatedAt) || 0 });
  state.ownedBy.set(id, owned);
  return owned;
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
