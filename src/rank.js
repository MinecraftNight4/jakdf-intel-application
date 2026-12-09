// Rango de un personaje (C / B / A / S) segun lo cerca que esta su build del maximo posible (manifest_profile_rank.json).
// progreso = promedio de (stat de la build - stat base) / (maximo - stat base) en HP, ATK, DEF y SPD. La base (personaje reclamado
// sin nada: nivel 1, sin dupes, potencial, arma ni uniparts) es el suelo y NO cuenta: reclamar un personaje deja la barra en 0.
// Ademas cuentan los dupes y el potencial (totalProgress). Editar RANKS para cambiar los umbrales.
export const RANKS = [["S", 0.9], ["A", 0.7], ["B", 0.4], ["C", 0]];            // [letra, progreso minimo]
export const RANK_COLORS = { S: "#3fe0e0", A: "#f0a030", B: "#a98cf0", C: "#8fb4ff" };

/** @param stats {Hp, Attack, Defense, Speed} @param max [hp, atk, def, spd] @param floor stats base (mismas claves) -> { progress 0..1, rank } */
export function rankOf(stats, max, floor = null) {
  if (!stats || !max) return { progress: 0, rank: "C" };
  const keys = ["Hp", "Attack", "Defense", "Speed"];
  const ratios = [];
  keys.forEach((k, i) => {
    const low = floor?.[k] ?? 0;
    if (max[i] - low > 0) ratios.push(Math.max(0, Math.min(1, (stats[k] - low) / (max[i] - low))));   // sin margen (max <= base): no cuenta
  });
  const progress = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 0;
  return { progress, rank: rankLetter(progress) };
}

export const rankLetter = (progress) => (RANKS.find(([, min]) => progress >= min) || RANKS[RANKS.length - 1])[0];

/** Progreso total del personaje: media de lo que suman sus stats (nivel, arma, uniparts y potencial, sobre la base), sus dupes (0-6)
 *  y su potencial (0-5, solo si lo admite). Los dupes no suben HP/ATK/DEF/SPD en los datos, por eso cuentan aparte. */
export function totalProgress(statsProgress, unit, hasPotential) {
  const parts = [statsProgress, Math.min(1, (unit?.dupes || 0) / 6)];
  if (hasPotential) parts.push(Math.min(1, (unit?.potential || 0) / 5));
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}
