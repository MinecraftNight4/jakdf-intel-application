// node test/manifest.test.mjs  (o: npm test) - los manifiestos reales del repo de datos se leen bien.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseCharacters, parseWeapons, parseUniparts } from "../src/remote.js";
const load = (k) => JSON.parse(readFileSync(new URL(`./fixtures/manifest_${k}.json`, import.meta.url), "utf8"));

const chars = parseCharacters(load("character"));
assert.equal(chars.length, 65);
const kafka = chars.find((c) => c.uuid === 10011605);
assert.deepEqual(kafka, { uuid: 10011605, name: "Kafka Hibino", prefix: "The Man Who Became a Kaiju", rarity: 4, damage_type: ["pierce"], element: [], character_rule: [] });
assert.deepEqual(chars.find((c) => c.uuid === 10020015).element, ["fire"]);
assert.equal(new Set(chars.map((c) => c.uuid)).size, chars.length);

const weapons = parseWeapons(load("weapon"));
assert.ok(weapons.length > 100);
assert.deepEqual(weapons[0], { uuid: 701001, name: "[Assault Rifle] AR-Lynx 75", base: "AR-Lynx 75", type: "Assault Rifle", tier: 4 });
const parts = parseUniparts(load("unipart"));
assert.equal(parts[0].uuid, 601300);
assert.equal(parts[0].name, "[Lizard-Type Kaiju α] Unimaterial");

assert.deepEqual(parseCharacters([{ nope: 1 }]), []);
const charsV2 = parseCharacters({ meta: {}, characters: { "10011605": { entry_uuid: 10011605, char_name_base: "Kafka Hibino", char_name_pref: "The Man Who Became a Kaiju", entry_tier: 4, comb_damg_type: ["pierce"], comb_damg_elem: [] } } });
assert.equal(charsV2.length, 1);
const restrictedV2 = parseCharacters({ characters: { "10020015": { entry_uuid: 10020015, char_name_base: "Kaiju No. 8", character_rule: ["base_disable_weapon", "base_disable_unipart"] } } });
assert.deepEqual(restrictedV2[0].character_rule, ["base_disable_weapon", "base_disable_unipart"]);
const weaponsV2 = parseWeapons({ weapons: { "701001": { entry_uuid: 701001, gear_name_full: "[Assault Rifle] AR-Lynx 75", gear_name_base: "AR-Lynx 75", gear_name_type: "Assault Rifle", entry_tier: 4 } } });
assert.equal(weaponsV2.length, 1);
const partsV2 = parseUniparts({ unipart_material: [{ entry_uuid: 601300, part_name_full: "[Lizard-Type Kaiju α] Unimaterial", part_name_base: "Unimaterial", part_name_pref: "[Lizard-Type Kaiju α]", entry_tier: 5 }], unipart_data: [{ Id: "601300" }] });
assert.equal(partsV2.length, 1);
console.log(`OK: manifiestos (${chars.length} personajes, ${weapons.length} armas, ${parts.length} uniparts)`);
