// Rango de un personaje (C / B / A / S).
// Cada stat (HP, ATK, DEF, SPD) compara la build contra el suelo (personaje reclamado, nivel 1, sin arma ni uniparts)
// y el maximo posible de ESE personaje (service_maxstats, que ya respeta base_disable_weapon / base_disable_unipart).
// Cada una aporta como mucho un 25%. Un stat que no puede crecer (maximo == suelo) aporta su 25%: ya esta en el techo.
// Dupes y potencial no se promedian aparte: solo cuentan si cambian esas cuatro stats. Editar RANKS para los umbrales.
export const RANKS = [["S", 0.9], ["A", 0.7], ["B", 0.4], ["C", 0]];            // [letra, progreso minimo]
export const RANK_COLORS = { S: "#3fe0e0", A: "#f0a030", B: "#a98cf0", C: "#8fb4ff" };

const STAT_KEYS = ["Hp", "Attack", "Defense", "Speed"];

/** @param stats {Hp, Attack, Defense, Speed} @param max [hp, atk, def, spd] @param floor stats base (mismas claves) -> { progress 0..1, rank } */
export function rankOf(stats, max, floor = null) {
  if (!stats || !max) return { progress: 0, rank: "C" };
  let progress = 0;
  STAT_KEYS.forEach((k, i) => {
    const low = Number(floor?.[k] ?? 0);
    const cap = Number(max[i]);
    const span = cap - low;
    // sin margen (el personaje no puede subir ese stat): el 25% ya esta conseguido
    const ratio = span > 0 ? Math.max(0, Math.min(1, (Number(stats[k]) - low) / span)) : (Number(stats[k]) >= cap ? 1 : 0);
    progress += ratio * 0.25;
  });
  return { progress, rank: rankLetter(progress) };
}

export const rankLetter = (progress) => (RANKS.find(([, min]) => progress >= min) || RANKS[RANKS.length - 1])[0];
