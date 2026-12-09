// Valores de referencia de PROMPT_FORMULAS_Y_MANIFIESTOS.md (seccion 9) y reglas del motor de stats.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCharacterRules, compute, pieceLabel, pieceOptions, pieceValue, unipartsAllowed, weaponAllowed, weaponFits } from "../shared/stats.js";
const data = JSON.parse(readFileSync(new URL("../public/calc.json", import.meta.url), "utf8"));
const p = (def, rarity, vi) => ({ def, rarity, vi });

// Kafka Attacker: nivel 100, lb 6, 6 dupes, arma 716002 stage 4 amp 100, serie 101 en las 3 piezas,
// guantes ATK 9,8 %, pecho Lethal Gauge 5,85 % (5,9 en pantalla), botas daño Impact 5,95 %.
const kafka = compute(data, "10011605", { dupes: 6 }, { id: "716002", level: 100, stage: 4, amp: 100 },
  { series: "101", pieces: [p("104", 4, 0), p("203", 4, 3), p("303", 4, 1)] });
assert.deepEqual([kafka.Hp, kafka.Attack, kafka.Defense, kafka.Speed], [2086, 2593, 1313, 94], JSON.stringify(kafka));

// Hakua Igarashi: arma 701019 stage 1 amp 0, serie 102, guantes DEF 10,9 %, pecho curacion 6,4 %, botas SPD +7.
const hakua = compute(data, "10270105", { dupes: 6 }, { id: "701019", level: 100, stage: 1, amp: 0 },
  { series: "102", pieces: [p("106", 4, 2), p("202", 4, 3), p("301", 4, 1)] });
assert.deepEqual([hakua.Hp, hakua.Attack, hakua.Defense, hakua.Speed], [2135, 864, 2178, 105], JSON.stringify(hakua));

// Reglas del manifiesto de personajes: deben trasladarse al calculador aunque no existan en manifest_core.
const mergedRules = applyCharacterRules(structuredClone(data), [{ uuid: 10020015, character_rule: ["base_disable_weapon", "base_disable_unipart"] }]);
assert.equal(weaponAllowed(mergedRules, "10020015"), false);
assert.equal(unipartsAllowed(mergedRules, "10020015", { potential: 5 }), false);
// Reglas auxiliares
assert.equal(weaponFits(data, "10011605", "716002"), true);
assert.equal(weaponFits(data, "10011605", "701019"), false);
assert.equal(weaponFits(data, "10020010", "701001"), false, "Kaiju No. 8 no usa arma");
const wd = { ...data, chars: { ...data.chars, "10011605": { ...data.chars["10011605"], r: ["base_disable_weapon"] } } };
assert.equal(weaponAllowed(wd, "10011605"), false);
assert.equal(weaponFits(wd, "10011605", "716002"), false);
const pd = { ...data, chars: { ...data.chars, "10011605": { ...data.chars["10011605"], r: ["base_disable_unipart"] } } };
assert.equal(unipartsAllowed(pd, "10011605", { potential: 5 }), false);
const ud = { ...data, chars: { ...data.chars, "10011605": { ...data.chars["10011605"], r: ["base_disable_unipart", "potential_enable_unipart"], u: 3 } } };
assert.equal(unipartsAllowed(ud, "10011605", { potential: 2 }), false);
assert.equal(unipartsAllowed(ud, "10011605", { potential: 3 }), true);
assert.equal(pieceValue(data, p("104", 4, 0)).value, 9.8);
assert.equal(pieceLabel(data, p("104", 4, 0)), "ATK 9.8%");
assert.equal(pieceLabel(data, p("301", 5, 4)), "SPD +20");
assert.equal(pieceLabel(data, p("303", 4, 1)), "Impact DMG 5.95%");
assert.equal(pieceOptions(data, "Arm").length, 6 * 3 * 5);
assert.ok(compute(data, "10011605", {}, null, null).Hp > 0);              // sin arma ni grupo tambien calcula
assert.equal(compute(data, "nope"), null);
// El maximo del manifest_profile_rank.json no se supera con ningun arma compatible en el mismo caso (Kafka HP max 3748)
assert.ok(data.max["10011605"][0] > kafka.Hp && data.max["10011605"][1] > kafka.Attack)   // maximos recalculados con el motor (npm run build:calc);
console.log("OK: motor de stats (Kafka y Hakua coinciden con el juego)");
