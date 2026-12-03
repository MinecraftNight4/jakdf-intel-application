// Perfil ({uuid: dupes}) <-> texto corto. Es el mismo formato que cogs/profile/codec.py (el bot lo lee y lo escribe).
//
// Version 2 (actual), pensada para UUID de 8 digitos:
//   byte 0   version (2)
//   resto    por cada personaje, ordenados por uuid, un entero LEB128 (7 bits por byte, el bit alto = sigue):
//            (uuid - uuid_anterior) * 8 + dupes     (el primer uuid_anterior es 0; dupes = 0..6)
// (El formato antiguo, version 1, ya no se lee: se pasa con migrate_profiles.py del bot.)
import { fromB64url, toB64url } from "./b64.js";

export const VERSION = 2;
export const MAX_DUPES = 6;
export const MAX_UUID = 2 ** 31 - 1;
export const MAX_ENTRIES = 2000;          // tope razonable: evita textos enormes

/** @param {Record<string, number>} owned  uuid -> dupes @returns {string} "" si no hay personajes */
export function pack(owned) {
  const entries = Object.entries(owned).map(([key, dupes]) => {
    const uuid = Number(key);
    if (!Number.isInteger(uuid) || uuid < 1 || uuid > MAX_UUID) throw new Error(`uuid invalido: ${key}`);
    return [uuid, Math.max(0, Math.min(MAX_DUPES, Math.trunc(Number(dupes)) || 0))];
  }).sort((a, b) => a[0] - b[0]);
  if (!entries.length) return "";
  if (entries.length > MAX_ENTRIES) throw new Error("perfil demasiado grande");
  const bytes = [VERSION];
  let last = 0;
  for (const [uuid, dupes] of entries) {
    let value = (uuid - last) * 8 + dupes;
    last = uuid;
    while (value >= 0x80) {
      bytes.push((value % 128) | 0x80);
      value = Math.floor(value / 128);
    }
    bytes.push(value);
  }
  return toB64url(bytes);
}

/** @returns {Record<number, number>} uuid -> dupes. Lanza Error si el texto no es un perfil valido. */
export function unpack(text) {
  if (!text) return {};
  let raw;
  try {
    raw = fromB64url(text);
  } catch {
    throw new Error("perfil ilegible");
  }
  if (raw.length === 0) throw new Error("version de perfil desconocida");
  if (raw[0] !== VERSION) throw new Error("version de perfil desconocida");
  if (raw.length > 1 + 5 * MAX_ENTRIES) throw new Error("perfil demasiado grande");
  const owned = {};
  let uuid = 0, value = 0, mul = 1, count = 0, open = false;
  for (let i = 1; i < raw.length; i++) {
    const byte = raw[i];
    value += (byte & 0x7f) * mul;
    if (byte & 0x80) {
      mul *= 128; open = true;
      if (mul > 2 ** 42) throw new Error("perfil ilegible");
      continue;
    }
    open = false;
    uuid += Math.floor(value / 8);
    if (value < 8 || uuid > MAX_UUID || ++count > MAX_ENTRIES) throw new Error("perfil ilegible");
    owned[uuid] = Math.min(MAX_DUPES, value % 8);
    value = 0; mul = 1;
  }
  if (open) throw new Error("perfil ilegible");
  return owned;
}
