import assert from "node:assert/strict";
import test from "node:test";
import { fetchRoster, fetchUniparts, fetchWeapons } from "../src/core/remote.js";

test("la lista de unidades sale de light_manifest.json del repo de datos", async () => {
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    if (String(url).endsWith("version.json")) return Response.json({ files: {} });
    return Response.json({ characters: [{ uuid: 1 }], weapons: [{ uuid: 2 }], uniparts: [{ uuid: 3 }] });
  };
  const [roster, weapons, uniparts] = await Promise.all([fetchRoster(), fetchWeapons(), fetchUniparts()]);
  assert.deepEqual([roster[0].uuid, weapons[0].uuid, uniparts[0].uuid], [1, 2, 3]);
  const lists = asked.filter((url) => url.endsWith("/manifest/light_manifest.json"));
  assert.equal(lists.length, 1);
  assert.ok(lists[0].startsWith("https://raw.githubusercontent.com/MinecraftNight4/jakdf-backup-data/"));
});
