// Genera public/manifest.json (~25 KB) a partir de los manifiestos completos de jakdf-backup-data (~20 MB).
// Es lo mismo que hacia api/manifest.js en cada peticion, pero una sola vez y como archivo estatico (gratis e ilimitado en Cloudflare).
//
// Uso:
//   npm run build:manifest                      # baja los manifiestos de GitHub
//   npm run build:manifest -- <carpeta>         # o lee manifest_characters.json, manifest_weapons.json y manifest_uniparts.json de una carpeta
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseCharacters, parseUniparts, parseWeapons } from "../shared/manifestParse.js";

const BASE = process.env.MANIFEST_BASE_URL || "https://raw.githubusercontent.com/MinecraftNight4/jakdf-backup-data/refs/heads/main/manifest";
const OUT = new URL("../public/manifest.json", import.meta.url);
const SOURCES = {
  characters: [["manifest_characters.json", "manifest_character.json"], parseCharacters],
  weapons: [["manifest_weapons.json", "manifest_weapon.json"], parseWeapons],
  uniparts: [["manifest_uniparts.json", "manifest_unipart.json"], parseUniparts],
};
const folder = process.argv[2];

async function load([names, parse]) {
  let lastError;
  for (const name of names) {
    try {
      if (folder) return parse(JSON.parse(await readFile(join(folder, name), "utf8")));
      const reply = await fetch(`${BASE}/${name}`, { signal: AbortSignal.timeout(60_000) });
      if (!reply.ok) throw new Error(`${name}: GitHub respondio ${reply.status}`);
      return parse(await reply.json());
    } catch (error) { lastError = error; }
  }
  throw lastError;
}

const out = Object.fromEntries(await Promise.all(Object.entries(SOURCES).map(async ([key, source]) => [key, await load(source)])));
if (!out.characters.length || !out.weapons.length) throw new Error("Manifiesto vacio: no se escribe public/manifest.json");
const text = JSON.stringify(out);
await writeFile(OUT, text);
console.log(`public/manifest.json: ${out.characters.length} personajes, ${out.weapons.length} armas, ${out.uniparts.length} uniparts (${(text.length / 1024).toFixed(1)} KB)`);
