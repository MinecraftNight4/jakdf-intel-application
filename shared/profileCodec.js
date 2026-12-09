// Datos del perfil como textos cortos (base64url). Mismo formato que cogs/profile/codec.py (el bot los lee y los escribe).
// Cada texto empieza por un byte de version (1); "" = sin datos. Los enteros son LEB128 (7 bits por byte, el bit alto = sigue).
//
//   data_unit   personajes obtenidos, ordenados por uuid:  varint(uuid - uuid_anterior)  varint(dupes | potential << 3 | level << 6)
//                 dupes 0-6 (el slider "Ascension"), potential 0-5 (solo si el personaje lo admite), level 0-100
//                 (textos antiguos sin nivel dan level 0 = sin dato, se calcula como nivel 1)
//   data_gear   armas obtenidas, ordenadas por uuid:        varint(delta)  varint(level | stage << 7 | amp << 10 | dupes << 17)
//                 level 0-100 (mejora), stage 0-4 (ascension), amp 0-100 (amplificacion), dupes 0-6
//   data_save   builds guardadas, ordenadas por personaje:  varint(delta de personaje)  varint(arma, 0 = ninguna)
//                 y 3 grupos de uniparts: varint(serie, 0 = grupo vacio) + 3 piezas (Arms, Chest, Legs) varint(0 = vacia
//                 o 1 + (def | (estrellas - 3) << 9 | indice_de_valor << 11)).
import { fromB64url, toB64url } from "./b64.js";

export const VERSION = 1;
export const MAX_DUPES = 6;
export const MAX_POTENTIAL = 5;
export const MAX_LEVEL = 100;
export const MAX_UUID = 2 ** 31 - 1;
export const MAX_ENTRIES = 2000;
export const GROUPS = 3;

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, Math.trunc(Number(value)) || 0));

function writeVarint(bytes, value) {
  while (value >= 0x80) { bytes.push((value % 128) | 0x80); value = Math.floor(value / 128); }
  bytes.push(value);
}

function readAll(text, what) {
  let raw;
  try { raw = fromB64url(text); } catch { throw new Error(`${what} ilegible`); }
  if (raw.length === 0 || raw[0] !== VERSION) throw new Error(`version de ${what} desconocida`);
  if (raw.length > 1 + 12 * MAX_ENTRIES * 12) throw new Error(`${what} demasiado grande`);
  const values = [];
  let value = 0, mul = 1, open = false;
  for (let i = 1; i < raw.length; i++) {
    value += (raw[i] & 0x7f) * mul;
    if (raw[i] & 0x80) { mul *= 128; open = true; if (mul > 2 ** 42) throw new Error(`${what} ilegible`); continue; }
    values.push(value); value = 0; mul = 1; open = false;
  }
  if (open) throw new Error(`${what} ilegible`);
  return values;
}

function checkUuid(key) {
  const uuid = Number(key);
  if (!Number.isInteger(uuid) || uuid < 1 || uuid > MAX_UUID) throw new Error(`uuid invalido: ${key}`);
  return uuid;
}

/** Entradas { uuid: objeto } -> texto. ``fields(entry)`` da el entero con los campos. */
function packMap(map, fields) {
  const entries = Object.entries(map).map(([key, entry]) => [checkUuid(key), fields(entry)]).sort((a, b) => a[0] - b[0]);
  if (!entries.length) return "";
  if (entries.length > MAX_ENTRIES) throw new Error("perfil demasiado grande");
  const bytes = [VERSION];
  let last = 0;
  for (const [uuid, value] of entries) { writeVarint(bytes, uuid - last); writeVarint(bytes, value); last = uuid; }
  return toB64url(bytes);
}

function unpackMap(text, what, entry) {
  if (!text) return {};
  const values = readAll(text, what);
  if (values.length % 2 || values.length / 2 > MAX_ENTRIES) throw new Error(`${what} ilegible`);
  const out = {};
  let uuid = 0;
  for (let i = 0; i < values.length; i += 2) {
    if (values[i] < 1) throw new Error(`${what} ilegible`);
    uuid += values[i];
    if (uuid > MAX_UUID) throw new Error(`${what} ilegible`);
    out[uuid] = entry(values[i + 1]);
  }
  return out;
}

// ---- data_unit: { uuid: { dupes, potential, level } }
export const packUnits = (units) => packMap(units, (u) => clamp(u.dupes, 0, MAX_DUPES) + clamp(u.potential, 0, MAX_POTENTIAL) * 8 + clamp(u.level, 0, MAX_LEVEL) * 64);
export const unpackUnits = (text) => unpackMap(text, "data_unit", (v) => ({ dupes: Math.min(MAX_DUPES, v & 7), potential: Math.min(MAX_POTENTIAL, (v >> 3) & 7), level: Math.min(MAX_LEVEL, Math.floor(v / 64)) }));

// ---- data_gear: { uuid: { level, stage, amp, dupes } }
export const packGear = (gear) => packMap(gear, (g) => clamp(g.level, 0, 100) + clamp(g.stage, 0, 4) * 128 + clamp(g.amp, 0, 100) * 1024 + clamp(g.dupes, 0, MAX_DUPES) * 131072);
export const unpackGear = (text) => unpackMap(text, "data_gear", (v) => ({
  level: Math.min(100, v % 128), stage: Math.min(4, Math.floor(v / 128) % 8), amp: Math.min(100, Math.floor(v / 1024) % 128), dupes: Math.min(MAX_DUPES, Math.floor(v / 131072) % 8),
}));

// ---- data_save: { personaje: { weapon, groups: [{ series, pieces: [{def, rarity, vi} | null x3] } x3] } }
export const emptyGroup = () => ({ series: 0, pieces: [null, null, null] });
export const emptyBuild = () => ({ weapon: 0, groups: Array.from({ length: GROUPS }, emptyGroup) });

const packPiece = (p) => (p ? 1 + (clamp(p.def, 1, 511) | ((clamp(p.rarity, 3, 5) - 3) << 9) | (clamp(p.vi, 0, 4) << 11)) : 0);
const unpackPiece = (v) => {
  if (!v) return null;
  const n = v - 1;
  return { def: n & 511, rarity: 3 + ((n >> 9) & 3), vi: (n >> 11) & 7 };
};

export function packSave(save) {
  const entries = Object.entries(save).map(([key, build]) => [checkUuid(key), build]).sort((a, b) => a[0] - b[0]);
  if (!entries.length) return "";
  if (entries.length > MAX_ENTRIES) throw new Error("perfil demasiado grande");
  const bytes = [VERSION];
  let last = 0;
  for (const [uuid, build] of entries) {
    writeVarint(bytes, uuid - last); last = uuid;
    writeVarint(bytes, clamp(build.weapon, 0, MAX_UUID));
    for (let g = 0; g < GROUPS; g++) {
      const group = build.groups?.[g] || emptyGroup();
      writeVarint(bytes, clamp(group.series, 0, 1023));
      for (let i = 0; i < 3; i++) writeVarint(bytes, packPiece(group.pieces?.[i]));
    }
  }
  return toB64url(bytes);
}

export function unpackSave(text) {
  if (!text) return {};
  const values = readAll(text, "data_save");
  const per = 2 + GROUPS * 4;
  if (values.length % per || values.length / per > MAX_ENTRIES) throw new Error("data_save ilegible");
  const out = {};
  let uuid = 0;
  for (let i = 0; i < values.length; i += per) {
    if (values[i] < 1) throw new Error("data_save ilegible");
    uuid += values[i];
    const build = { weapon: values[i + 1], groups: [] };
    for (let g = 0; g < GROUPS; g++) {
      const at = i + 2 + g * 4;
      build.groups.push({ series: values[at], pieces: [unpackPiece(values[at + 1]), unpackPiece(values[at + 2]), unpackPiece(values[at + 3])] });
    }
    out[uuid] = build;
  }
  return out;
}

/** true si la build no guarda nada (se puede borrar). */
export const isEmptyBuild = (b) => !b.weapon && b.groups.every((g) => !g.series && g.pieces.every((p) => !p));
