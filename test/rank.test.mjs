import assert from "node:assert/strict";
import { rankOf } from "../src/rank.js";
const max = [1000, 100, 100, 100];
assert.equal(rankOf({ Hp: 1000, Attack: 100, Defense: 100, Speed: 100 }, max).rank, "S");
assert.equal(rankOf({ Hp: 800, Attack: 80, Defense: 80, Speed: 80 }, max).rank, "A");
assert.equal(rankOf({ Hp: 500, Attack: 50, Defense: 50, Speed: 50 }, max).rank, "B");
assert.equal(rankOf({ Hp: 100, Attack: 10, Defense: 10, Speed: 10 }, max).rank, "C");
assert.equal(rankOf({ Hp: 5000, Attack: 500, Defense: 500, Speed: 500 }, max).progress, 1);      // nunca pasa de 100 %
assert.deepEqual(rankOf(null, max), { progress: 0, rank: "C" });
console.log("OK: rangos");
