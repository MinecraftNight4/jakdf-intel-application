import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weaponStats } from "../shared/stats.js";
import { characterReport, compatibleWeapons, hasPotential, statDiff } from "../src/profileModel.js";
const data = JSON.parse(readFileSync(new URL("../public/calc.json", import.meta.url), "utf8"));
const p = (def, rarity, vi) => ({ def, rarity, vi });
const profile = {
  units: { 10011605: { dupes: 6, potential: 0, level: 100 }, 10020010: { dupes: 0, potential: 5, level: 100 } },
  gear: { 716002: { level: 100, stage: 4, amp: 100, dupes: 0 }, 701019: { level: 1, stage: 0, amp: 0, dupes: 0 } },
  save: { 10011605: { weapon: 716002, groups: [
    { series: 101, pieces: [p("104", 4, 0), p("203", 4, 3), p("303", 4, 1)] },
    { series: 0, pieces: [null, null, null] },
    { series: 101, pieces: [p("102", 5, 4), p("204", 5, 4), p("303", 5, 4)] }] } },
};
const r = characterReport(data, profile, "10011605");
assert.deepEqual([r.groups[0].Hp, r.groups[0].Attack, r.groups[0].Defense, r.groups[0].Speed], [2086, 2593, 1313, 94]);
assert.equal(r.groups[1], null);
assert.equal(r.best, 2, "el grupo 3 tiene piezas 5★: mejor progreso");
assert.ok(r.progress > 0 && r.progress < 1 && "SABC".includes(r.rank));
assert.ok(statDiff(r.groups[2], r.groups[0]).Hp > 0 || statDiff(r.groups[2], r.groups[0]).Attack > 0);
const bare = characterReport(data, profile, "10020010");                   // sin build: personaje con su potencial, sin arma
assert.equal(bare.best, -1);
assert.ok(bare.stats.Hp > 0);
assert.deepEqual(compatibleWeapons(data, profile, "10011605"), ["716002"]);
assert.deepEqual(compatibleWeapons(data, profile, "10020010"), []);
assert.equal(hasPotential(data, "10020010"), true);
assert.equal(hasPotential(data, "10011605"), false);
const fresh = { units: { 10011605: { dupes: 0, potential: 0, level: 1 } }, gear: {}, save: {} };       // recien reclamado: la barra esta vacia
assert.equal(characterReport(data, fresh, "10011605").progress, 0);
const lv = { ...fresh, units: { 10011605: { dupes: 0, potential: 0, level: 100 } } };
assert.ok(characterReport(data, lv, "10011605").progress > 0, "subir de nivel carga la barra");
const dp = { ...fresh, units: { 10011605: { dupes: 6, potential: 0, level: 1 } } };
assert.ok(characterReport(data, dp, "10011605").progress > 0, "los dupes cargan la barra");
const pot = { ...fresh, units: { 10020010: { dupes: 0, potential: 5, level: 1 } } };
assert.ok(characterReport(data, pot, "10020010").progress > 0, "el potencial carga la barra");
const full = { units: { 10011605: { dupes: 6, potential: 0, level: 100 } }, gear: profile.gear, save: profile.save };
assert.ok(characterReport(data, full, "10011605").progress > characterReport(data, lv, "10011605").progress);
const ws = weaponStats(data, { id: "716002", level: 100, stage: 4, amp: 100 });
assert.ok(ws.Hp > 0 && ws.Attack > 0 && ws.Defense > 0 && ws.Speed === undefined);
assert.ok(weaponStats(data, { id: "716002", level: 1, stage: 0, amp: 0 }).Attack < ws.Attack);
console.log("OK: modelo del perfil");
