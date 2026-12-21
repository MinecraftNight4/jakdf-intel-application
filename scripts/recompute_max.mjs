// Auditoría opcional: compara el motor de la app con los maxStats canónicos ya copiados desde el manifiesto.
// Este script NO modifica light_catalog.json. Los máximos del manifiesto son la fuente de verdad porque incorporan restricciones individuales.
import fs from "node:fs";
import { compute, statTypes, valueOptions, weaponFits, unipartsAllowed } from "../shared/stats.js";

const FILE = process.argv[2];                              // ruta a light_catalog.json (repo jakdf-backup-data)
if (!FILE) throw new Error("uso: node scripts/recompute_max.mjs <light_catalog.json>");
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
let differences = 0;
for (const cid of Object.keys(result)) {
  result[cid].forEach((value, index) => {
    const canonical = data.max[cid]?.[index];
    if (canonical !== undefined && Math.abs(value - canonical) > 0.01) differences++;
  });
}
console.log(`Auditoría: ${differences} diferencias contra maxStats del manifiesto. light_catalog.json no fue modificado.`);
