// node test/manifest.test.mjs  (o: npm test) - los manifiestos reales del repo de datos se leen bien.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCharacters, parseWeapons, parseUniparts } from "../src/remote.js";
const load = (k) => JSON.parse(readFileSync(new URL(`./fixtures/manifest_${k}.json`, import.meta.url), "utf8"));

const chars = parseCharacters(load("character"));
assert.equal(chars.length, 65);
const kafka = chars.find((c) => c.uuid === 10011605);
assert.deepEqual(kafka, { uuid: 10011605, name: "Kafka Hibino", prefix: "The Man Who Became a Kaiju", rarity: 4, damage_type: ["pierce"], element: [] });
assert.deepEqual(chars.find((c) => c.uuid === 10020015).element, ["fire"]);
assert.equal(new Set(chars.map((c) => c.uuid)).size, chars.length);

const weapons = parseWeapons(load("weapon"));
assert.ok(weapons.length > 100);
assert.deepEqual(weapons[0], { uuid: 701001, name: "[Assault Rifle] AR-Lynx 75", base: "AR-Lynx 75", type: "Assault Rifle", tier: 4 });
const parts = parseUniparts(load("unipart"));
assert.equal(parts[0].uuid, 601300);
assert.equal(parts[0].name, "[Lizard-Type Kaiju α] Unimaterial");

assert.deepEqual(parseCharacters([{ nope: 1 }]), []);
console.log(`OK: manifiestos (${chars.length} personajes, ${weapons.length} armas, ${parts.length} uniparts)`);
