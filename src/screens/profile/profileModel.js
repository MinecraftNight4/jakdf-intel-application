// Logica (sin interfaz) del perfil: stats de la build de un personaje, mejor grupo y recuentos.
import { emptyBuild } from "../../../shared/profileCodec.js";
import { compute, floorStats, weaponFits } from "../../../shared/stats.js";
import { rankOf } from "./rank.js";

/** Arma equipada en la build: { id, level, stage, amp } leida de data_gear, o null si no esta cargada en la cuenta. */
export function equippedWeapon(profile, build) {
  const g = build?.weapon ? profile.gear[build.weapon] : null;
  return g ? { id: String(build.weapon), level: g.level, stage: g.stage, amp: g.amp } : null;
}

/** ``{ build, weapon, groups: [stats | null x3], best, stats, ...rankOf }`` de un personaje de la cuenta.
 *  Un grupo sin serie queda en null; ``stats`` = el mejor grupo (el de mas progreso) o, sin grupos, el personaje con su arma. */
export function characterReport(data, profile, cid) {
  const unit = profile.units[cid];
  const build = profile.save[cid] || emptyBuild();
  const weapon = equippedWeapon(profile, build);
  const max = data.max[cid];
  const floor = floorStats(data, cid);
  const groups = build.groups.map((g) => (g.series ? compute(data, cid, unit, weapon, g) : null));
  let best = -1, bestProgress = -1;
  groups.forEach((stats, i) => {
    const p = stats ? rankOf(stats, max, floor).progress : -1;      // el mejor grupo = el de mas stats
    if (p > bestProgress) { best = i; bestProgress = p; }
  });
  const stats = best >= 0 ? groups[best] : compute(data, cid, unit, weapon, null);   // sin grupos: personaje + arma
  const { progress, rank } = rankOf(stats, max, floor);
  return { build, weapon, groups, best, stats, statsProgress: progress, progress, rank };
}

/** Armas de la cuenta que puede usar un personaje. */
export const compatibleWeapons = (data, profile, cid) => Object.keys(profile.gear).filter((wid) => weaponFits(data, cid, wid));

/** Si un personaje admite Potential: algun paso aporta stats, o el potencial desbloquea uniparts.
 *  Filas vacias (el manifiesto trae 0..5 en cero) no cuentan: el personaje no tiene esa caracteristica. */
export const hasPotential = (data, cid) => {
  const ch = data.chars[cid];
  if (!ch) return false;
  if ((ch.r || ch.character_rule || []).includes("potential_enable_unipart")) return true;
  return (ch.p || []).some((step) => Array.isArray(step) && step.length > 0);
};

/** Diferencia de stats de un grupo frente a otro: { Hp: +12, ... } (solo los que cambian). */
export function statDiff(a, b) {
  const out = {};
  for (const k of ["Hp", "Attack", "Defense", "Speed", "CriticalRate", "CriticalDamage"]) {
    const d = Math.round(((a?.[k] || 0) - (b?.[k] || 0)) * 100) / 100;
    if (d) out[k] = d;
  }
  return out;
}
