import assert from "node:assert/strict";
import { rankOf } from "../src/rank.js";
const max = [1000, 100, 100, 100];
assert.equal(rankOf({ Hp: 1000, Attack: 100, Defense: 100, Speed: 100 }, max).rank, "S");
assert.equal(rankOf({ Hp: 800, Attack: 80, Defense: 80, Speed: 80 }, max).rank, "A");
assert.equal(rankOf({ Hp: 500, Attack: 50, Defense: 50, Speed: 50 }, max).rank, "B");
assert.equal(rankOf({ Hp: 100, Attack: 10, Defense: 10, Speed: 10 }, max).rank, "C");
assert.equal(rankOf({ Hp: 5000, Attack: 500, Defense: 500, Speed: 500 }, max).progress, 1);      // nunca pasa de 100 %
assert.deepEqual(rankOf(null, max), { progress: 0, rank: "C" });
const floor = { Hp: 200, Attack: 20, Defense: 20, Speed: 20 };      // la base NO cuenta: sobre el suelo el progreso es 0
assert.equal(rankOf(floor, max, floor).progress, 0);
assert.equal(rankOf(max.reduce((o, v, i) => ({ ...o, [["Hp", "Attack", "Defense", "Speed"][i]]: v }), {}), max, floor).progress, 1);
assert.ok(Math.abs(rankOf({ Hp: 600, Attack: 60, Defense: 60, Speed: 60 }, max, floor).progress - 0.5) < 1e-9);
console.log("OK: rangos");
