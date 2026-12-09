// node test/codec.test.mjs  (o: npm test)
// Comprueba que los codecs de JavaScript leen y escriben igual que los de Python (test/vectors.json).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import zlib from "node:zlib";
import * as profile from "../shared/profileCodec.js";
import * as squad from "../shared/squadCodec.js";

squad.configureZlib({
  deflate: (b) => new Uint8Array(zlib.deflateSync(b, { level: 9 })),
  inflate: (b) => new Uint8Array(zlib.inflateSync(b)),
});
const vectors = JSON.parse(readFileSync(new URL("./vectors.json", import.meta.url), "utf8"));

for (const { data, text } of vectors.units) {                      // data_unit: igual que Python
  const expected = Object.fromEntries(Object.entries(data).map(([k, [dupes, potential, level]]) => [k, { dupes, potential, level }]));
  assert.deepEqual(profile.unpackUnits(text), expected, `unpack ${text}`);
  assert.equal(profile.packUnits(expected), text, `pack ${text}`);
}
for (const { data, text } of vectors.gear) {                       // data_gear
  const expected = Object.fromEntries(Object.entries(data).map(([k, [level, stage, amp, dupes]]) => [k, { level, stage, amp, dupes }]));
  assert.deepEqual(profile.unpackGear(text), expected, `unpack ${text}`);
  assert.equal(profile.packGear(expected), text, `pack ${text}`);
}
const save = { 10011605: { weapon: 716002, groups: [
  { series: 101, pieces: [{ def: 104, rarity: 4, vi: 0 }, { def: 203, rarity: 4, vi: 3 }, { def: 303, rarity: 5, vi: 4 }] },
  profile.emptyGroup(), { series: 114, pieces: [{ def: 301, rarity: 3, vi: 2 }, null, null] }] } };
assert.deepEqual(profile.unpackSave(profile.packSave(save)), save);                           // data_save (ida y vuelta)
assert.equal(profile.packSave(save), "AdWH4wTi2Stl6QTMNbBKAAAAAHKuIgAA");                      // y el mismo texto que Python valida (count_save == 1)
assert.equal(profile.packSave({}), "");
assert.ok(profile.isEmptyBuild(profile.emptyBuild()) && !profile.isEmptyBuild(save[10011605]));
for (const bad of ["!!!", "AAAA", "Zm9v", "AgGB", "AgA", "AQGB", "Ag" + "A".repeat(20000)]) {
  assert.throws(() => profile.unpackUnits(bad), bad.slice(0, 8));
  assert.throws(() => profile.unpackGear(bad), bad.slice(0, 8));
  assert.throws(() => profile.unpackSave(bad), bad.slice(0, 8));
}
assert.equal(profile.packUnits({ 3: { dupes: 99, potential: 99, level: 999 } }), profile.packUnits({ 3: { dupes: 6, potential: 5, level: 100 } }));   // se recorta
assert.throws(() => profile.packUnits({ 0: { dupes: 1 } }));
assert.throws(() => profile.packUnits({ [2 ** 31]: { dupes: 1 } }));
assert.equal(profile.packUnits({ 5: { dupes: 0 }, 10011605: { dupes: 2 } }), profile.packUnits({ 10011605: { dupes: 2 }, 5: { dupes: 0 } }));

for (const b of vectors.builds) {
  const got = squad.decode(b.code);
  assert.deepEqual(got, { creatorId: b.creator, accountId: b.account, slots: b.slots, description: b.description });
  const again = squad.encode(b.creator, b.slots, b.account, b.description);
  assert.equal(again, b.code, "JS escribe el mismo codigo que Python");
  assert.deepEqual(squad.decode(again), got);
  assert.deepEqual(squad.decode(`  squadcode:\`${b.code}\`\n`), got);              // como lo pega la gente
}
assert.throws(() => squad.decode("EAAAAAAAAAABAQIDBO05"), squad.CodeError);                    // formato viejo: ya no se lee
const good = vectors.builds[0].code;
assert.throws(() => squad.decode(good.slice(0, -3)), squad.CodeError);
assert.throws(() => squad.decode(good.slice(0, 10) + (good[10] === "A" ? "B" : "A") + good.slice(11)), squad.CodeError);
assert.throws(() => squad.decode("hola"), squad.CodeError);
assert.equal(squad.fitDescription("a\n".repeat(14)).split("\n").length, 11);

console.log(`OK: ${vectors.units.length} unit / ${vectors.gear.length} gear y ${vectors.builds.length} builds iguales a Python`);
