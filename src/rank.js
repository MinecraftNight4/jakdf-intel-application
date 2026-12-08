// Rango de un personaje (C / B / A / S) segun lo cerca que esta su build del maximo posible (manifest_profile_rank.json).
// progreso = promedio de (HP, ATK, DEF, SPD de la build) / maximo del personaje. Editar RANKS para cambiar los umbrales.
export const RANKS = [["S", 0.9], ["A", 0.7], ["B", 0.4], ["C", 0]];            // [letra, progreso minimo]
export const RANK_COLORS = { S: "#3fe0e0", A: "#f0a030", B: "#a98cf0", C: "#8fb4ff" };

/** @param stats {Hp, Attack, Defense, Speed} @param max [hp, atk, def, spd] -> { progress 0..1, rank } */
export function rankOf(stats, max) {
  if (!stats || !max) return { progress: 0, rank: "C" };
  const keys = ["Hp", "Attack", "Defense", "Speed"];
  const ratios = keys.map((k, i) => (max[i] > 0 ? Math.min(1, stats[k] / max[i]) : 0));
  const progress = ratios.reduce((a, b) => a + b, 0) / keys.length;
  return { progress, rank: (RANKS.find(([, min]) => progress >= min) || RANKS[RANKS.length - 1])[0] };
}
