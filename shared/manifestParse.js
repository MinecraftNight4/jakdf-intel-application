// Lectura de los manifiestos del juego (personajes, armas, uniparts) a la forma minima que usa la Activity.
// Compartido: lo usa el cliente (respaldo, si /api/manifest falla) y api/manifest.js (el camino normal).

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
