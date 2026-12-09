// Recalcula los maximos de HP/ATK/DEF/SPD de cada personaje con el MISMO motor que usa la app (shared/stats.js), asi la barra de
// rango y el calculo nunca se contradicen. Condiciones: nivel 100, todos los dupes y potenciales, arma del tipo correcto al nivel 100
// con ascension 4 y amplificacion 100, y un grupo de Unipart (un material en las 3 piezas, 5★) con el mejor valor de la pieza relevante.
// Uso:  node scripts/recompute_max.mjs [--check]     (--check solo compara con el calc.json actual y no escribe)
import fs from "node:fs";
import { compute, statTypes, valueOptions, weaponFits, unipartsAllowed } from "../shared/stats.js";

const FILE = new URL("../public/calc.json", import.meta.url);
const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
const KEYS = ["Hp", "Attack", "Defense", "Speed"];
const best5 = (def) => { const o = valueOptions(data, def)[0]; return { def: Number(def), rarity: o.rarity, vi: o.vi }; };
const filler = (slot) => best5(statTypes(data, slot)[0].def);
const relevant = (slot, key) => statTypes(data, slot).filter((t) => data.defs[t.def].t === key).map((t) => best5(t.def));
const SLOT_OF = { Hp: "Arm", Attack: "Arm", Defense: "Arm", Speed: "Leg" };
const SLOT_INDEX = { Arm: 0, Body: 1, Leg: 2 };

const result = {};
for (const cid of Object.keys(data.chars)) {
  const ch = data.chars[cid];
  const unit = { dupes: 6, potential: ch.p.length ? 5 : 0, level: 100 };
  const weapons = ch.t === "" || ch.t === undefined ? [null] : Object.keys(data.weapons).filter((wid) => weaponFits(data, cid, wid)).map((id) => ({ id, level: 100, stage: 4, amp: 100 }));
  const canUseParts = unipartsAllowed(data, cid, unit);
  const max = [];
  for (const key of KEYS) {
    const slot = SLOT_OF[key];
    let top = 0;
    if (canUseParts) {
      for (const weapon of weapons) for (const series of Object.keys(data.series)) for (const piece of relevant(slot, key)) {
        const pieces = [filler("Arm"), filler("Body"), filler("Leg")];
        pieces[SLOT_INDEX[slot]] = piece;
        top = Math.max(top, compute(data, cid, unit, weapon, { series: Number(series), pieces })[key]);
      }
    } else for (const weapon of weapons) top = Math.max(top, compute(data, cid, unit, weapon, null)[key]);
    // sin pieza relevante en la posicion (no deberia pasar): se queda con el valor sin uniparts
    max.push(top || compute(data, cid, unit, weapons[0], null)[key]);
  }
  result[cid] = max;
}
if (process.argv.includes("--check")) {
  let worse = 0;
  for (const cid of Object.keys(result)) result[cid].forEach((v, i) => { if (v !== data.max[cid][i]) worse++; });
  console.log(`${worse} de ${Object.keys(result).length * 4} maximos distintos del calc.json actual`);
  const sample = Object.keys(result).slice(0, 4).map((cid) => `${cid}: nuevo ${result[cid]} | actual ${data.max[cid]}`);
  console.log(sample.join("\n"));
} else {
  data.max = result;
  fs.writeFileSync(FILE, JSON.stringify(data));
  console.log(`maximos recalculados para ${Object.keys(result).length} personajes`);
}
