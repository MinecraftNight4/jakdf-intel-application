// Motor de stats (HP / ATK / DEF / SPD / crit) de un personaje con su arma y un grupo de uniparts.
// Sigue las formulas de PROMPT_FORMULAS_Y_MANIFIESTOS.md (seccion 3) y se valida con sus valores de referencia (test/stats.test.mjs).
// Usa los datos reducidos de manifest/light_catalog.json (se genera en jakdf-backup-data). Nivel 100 y nivel maximo 6 fijos.
//
// Supuestos SIN verificar en el juego (los mismos del documento): amplificacion intermedia proporcional, umbrales de set
// de 2/3 piezas, en sets mixtos manda la rareza menor, stats fijos de uniparts despues del porcentaje, bonus planos de
// limit break antes de los porcentajes, el tier del arma en niveles limite (20/40/...) aun sin subir.
export const STATS = ["Hp", "Attack", "Defense"];
export const LEVEL = 100;                                    // nivel por defecto si el personaje no trae ``level``
export const SLOTS = ["Arm", "Body", "Leg"];                 // guantes, pecho, botas
export const SLOT_NAMES = { Arm: "Arms", Body: "Chest", Leg: "Legs" };

const r2 = (x) => Math.round(x * 100) / 100;                 // Math.round de JS (los .5 suben), como el juego
const grow = (b, c, level) => b + Math.floor((c * (level - 1)) / 100);

/** Valor real de una pieza: lista fija por rareza (3-5) e indice 0-4. Hp/ATK/DEF/SPD fijos van tal cual; lo demas viene x100. */
export function pieceValue(data, piece) {
  const def = data.defs[piece.def];
  if (!def) return null;
  const raw = (def.v[String(piece.rarity)] || [])[piece.vi];
  if (raw === undefined) return null;
  const flat = !def.r && (STATS.includes(def.t) || def.t === "Speed");
  return { def, flat, value: flat ? raw : raw / 100 };
}

const STAT_NAMES = { Hp: "HP", Attack: "ATK", Defense: "DEF", Speed: "SPD", Heal: "Healing", LethalGauge: "Ult. Gauge", CriticalRate: "Crit Rate",
  CriticalDamage: "Crit DMG", StateChangeDeal: "Effect Hit", StateChangeGuard: "Effect RES" };

/** Nombre del tipo de stat de una pieza ("ATK %", "HP (flat)", "SPD", "Impact DMG %") para el dropdown "Stat Type". */
export function statTypeLabel(data, defId) {
  const def = data.defs[defId];
  if (!def) return "-";
  const name = def.t === "AttributeDamage" ? `${def.a} DMG` : STAT_NAMES[def.t] || def.t;
  const flat = !def.r && (STATS.includes(def.t) || def.t === "Speed");
  return flat ? (def.t === "Speed" ? name : `${name} (flat)`) : `${name} %`;
}

/** Solo el valor de una pieza para el dropdown "Value": "+414", "9.8%". */
export function pieceValueText(data, piece) {
  const v = pieceValue(data, piece);
  if (!v) return "-";
  const num = Number.isInteger(v.value) ? String(v.value) : String(Math.round(v.value * 100) / 100);
  return v.flat ? `+${num}` : `${num}%`;
}

/** Tipos de stat posibles en una posicion: [{ def, label }] (sin repetir). */
export const statTypes = (data, slot) => Object.entries(data.defs).filter(([, d]) => d.p === slot).map(([id]) => ({ def: id, label: statTypeLabel(data, id) }));

/** Valores posibles de un tipo de stat: [{ rarity, vi }] de 5 a 3 estrellas, del mayor al menor valor dentro de cada rareza. */
export function valueOptions(data, defId) {
  const def = data.defs[defId];
  const out = [];
  for (const rarity of [5, 4, 3]) (def?.v[String(rarity)] || []).forEach((_, vi) => out.push({ rarity, vi }));
  return out.sort((a, b) => b.rarity - a.rarity || b.vi - a.vi);
}

/** Texto de una opcion de pieza para el dropdown: "ATK 9.8%", "Impact DMG 5.95%", "Speed +12". */
export function pieceLabel(data, piece) {
  const v = pieceValue(data, piece);
  if (!v) return "-";
  const name = { Hp: "HP", Attack: "ATK", Defense: "DEF", Speed: "SPD", Heal: "Healing", LethalGauge: "Ult. Gauge", CriticalRate: "Crit Rate",
    CriticalDamage: "Crit DMG", StateChangeDeal: "Effect Hit", StateChangeGuard: "Effect RES", AttributeDamage: `${v.def.a} DMG` }[v.def.t] || v.def.t;
  const num = Number.isInteger(v.value) ? String(v.value) : String(Math.round(v.value * 100) / 100);
  return v.flat ? `${name} +${num}` : `${name} ${num}%`;
}

/** Todas las opciones posibles de una posicion: [{ def, rarity, vi }] ordenadas por estrellas (5 -> 3), stat y valor. */
export function pieceOptions(data, slot) {
  const out = [];
  for (const [id, def] of Object.entries(data.defs)) {
    if (def.p !== slot) continue;
    for (const rarity of [5, 4, 3]) (def.v[String(rarity)] || []).forEach((_, vi) => out.push({ def: id, rarity, vi }));
  }
  return out;
}

/** Incorpora las reglas de manifest_character.json al calculador reducido. Las reglas viven en ese manifiesto, no en manifest_core. */
export function applyCharacterRules(data, roster) {
  for (const char of roster) {
    const entry = data.chars[String(char.uuid)];
    if (!entry) continue;
    entry.r = [...new Set([...(entry.r || []), ...(char.character_rule || [])])];
  }
  return data;
}
const characterRules = (data, cid) => new Set(data.chars[cid]?.r || data.chars[cid]?.character_rule || []);
export const weaponAllowed = (data, cid) => !characterRules(data, cid).has("base_disable_weapon");
export const unipartsAllowed = (data, cid, unit = {}) => {
  const rules = characterRules(data, cid);
  if (rules.has("potential_enable_unipart")) return Number(unit.potential || 0) >= Number(data.chars[cid]?.u ?? 1);
  return !rules.has("base_disable_unipart");
};
export const weaponFits = (data, cid, wid) => weaponAllowed(data, cid)
  && Boolean(data.chars[cid]?.t) && data.chars[cid].t === data.weapons[wid]?.t;

/**
 * @param unit   { dupes 0-6, potential 0-5, level 0-100 (0 = 1; sin level = 100) }
 * @param weapon { id, level 1-100, stage 0-4, amp 0-100 } o null
 * @param group  { series, pieces: [{def, rarity, vi} x3 (Arm, Body, Leg)] } o null
 * @returns { Hp, Attack, Defense, Speed, CriticalRate, CriticalDamage }
 */
export function compute(data, cid, unit = {}, weapon = null, group = null) {
  const ch = data.chars[cid];
  if (!ch) return null;
  const level = unit.level === undefined ? LEVEL : Math.max(1, Math.min(LEVEL, unit.level | 0));
  const base = STATS.map((_, i) => grow(ch.b[i], ch.c[i], level) + ch.la[i]);
  const flat = { Hp: 0, Attack: 0, Defense: 0, Speed: 0 };
  const pct = { Hp: 0, Attack: 0, Defense: 0 };
  const extra = {};
  const add = (type, attr, value) => {
    if (type in pct) pct[type] = r2(pct[type] + value);
    else { const key = attr ? `${type}:${attr}` : type; extra[key] = r2((extra[key] || 0) + value); }
  };

  for (const [t, a, v] of ch.lp) add(t, a, v);
  for (const list of ch.d.slice(0, Math.max(0, Math.min(6, unit.dupes | 0)))) for (const [t, a, v] of list) add(t, a, v);
  for (const list of ch.p.slice(0, Math.max(0, Math.min(ch.p.length, unit.potential | 0)))) {
    for (const [t, a, v] of list) {
      if (t in pct) flat[t] += v;                                         // Hp/Attack/Defense: suma plana
      else if (t === "Speed") extra.Speed = r2((extra.Speed || 0) + v);   // Speed: tal cual
      else add(t, a, v / 100);
    }
  }

  const w = weaponAllowed(data, cid) && weapon && data.weapons[weapon.id];
  if (w) {
    const level = Math.max(1, Math.min(LEVEL, weapon.level | 0 || 1));
    const tier = (data.tiers.find(([, max]) => max >= level) || data.tiers[data.tiers.length - 1])[0];
    const amp = Math.max(0, Math.min(100, weapon.amp | 0));
    for (let i = 0; i < 3; i++) base[i] += grow(w.s[i], w.g[i], level) + Math.floor((w.a[i] * amp) / 100) + w.l[tier][i];
    const stage = Math.max(0, Math.min(4, weapon.stage | 0));
    for (const [t, a, vals] of w.f) add(t, a, vals[Math.min(stage, vals.length - 1)]);
  }

  if (group && unipartsAllowed(data, cid, unit)) {
    const parts = group.pieces.map((p) => p && pieceValue(data, p));
    const s = data.series[group.series];
    if (s) {
      for (const p of parts) {
        if (!p) continue;
        const { def, flat: isFlat, value } = p;
        if (isFlat) flat[def.t] = r2(flat[def.t] + value);
        else add(def.t, def.a, value);
      }
      const pieces = group.pieces.filter((p, i) => p && parts[i]);
      if (pieces.length >= 2) {
        const idx = Math.min(...pieces.map((p) => p.rarity)) - 3;
        s.s.slice(0, pieces.length >= 3 ? 2 : 1).forEach(([t, a, vals]) => add(t, a, vals[Math.min(idx, vals.length - 1)]));
      }
    }
  }

  const out = {};
  // el stat fijo de las uniparts se suma a la base ANTES de aplicar el porcentaje
  STATS.forEach((k, i) => { const full = base[i] + Math.floor(flat[k]); out[k] = full + Math.floor((full * Math.round(pct[k] * 100)) / 10000); });
  out.Speed = ch.b[3] + flat.Speed + (extra.Speed || 0);
  out.CriticalRate = r2(5 + (extra.CriticalRate || 0));
  out.CriticalDamage = r2(50 + (extra.CriticalDamage || 0));
  return out;
}

/** Stats propios de un arma ({ Hp, Attack, Defense }) con su nivel, ascension no (solo da %), amplificacion y tier de nivel. */
export function weaponStats(data, weapon) {
  const w = weapon && data.weapons[weapon.id];
  if (!w) return null;
  const level = Math.max(1, Math.min(LEVEL, weapon.level | 0 || 1));
  const tier = (data.tiers.find(([, max]) => max >= level) || data.tiers[data.tiers.length - 1])[0];
  const amp = Math.max(0, Math.min(100, weapon.amp | 0));
  const out = {};
  STATS.forEach((k, i) => { out[k] = grow(w.s[i], w.g[i], level) + Math.floor((w.a[i] * amp) / 100) + w.l[tier][i]; });
  return out;
}

/** Stats minimos de un personaje reclamado sin nada mas (nivel 1, sin dupes, potencial, arma ni uniparts): el "suelo" del rango. */
export const floorStats = (data, cid) => compute(data, cid, { dupes: 0, potential: 0, level: 1 }, null, null);
