// GET /api/manifest -> { characters: [...], weapons: [...], uniparts: [...] }
// Descarga los manifiestos completos del repositorio de respaldo (~20 MB, casi todo ``stats``), deja solo los campos que usa
// la Activity (~25 KB, ~4 KB comprimido) y lo sirve con cache en el CDN de Vercel. Antes el telefono bajaba y parseaba esos
// 20 MB en cada arranque; ahora lo hace el servidor una vez cada pocos minutos. Es informacion publica: no pide sesion
// (asi puede pedirse mientras Discord autentica y el CDN puede cachearla).
import { parseCharacters, parseUniparts, parseWeapons } from "../shared/manifestParse.js";

const BASE = process.env.MANIFEST_BASE_URL || "https://raw.githubusercontent.com/MinecraftNight4/jakdf-backup-data/refs/heads/main/manifest";

// Cada manifiesto con su nombre actual y el antiguo (singular), igual que el respaldo del cliente.
const SOURCES = {
  characters: [["manifest_characters.json", "manifest_character.json"], parseCharacters],
  weapons: [["manifest_weapons.json", "manifest_weapon.json"], parseWeapons],
  uniparts: [["manifest_uniparts.json", "manifest_unipart.json"], parseUniparts],
};

async function load([names, parse]) {
  let lastError;
  for (const name of names) {
    try {
      const reply = await fetch(`${BASE}/${name}`, { signal: AbortSignal.timeout(8000) });
      if (!reply.ok) throw new Error(`${name}: GitHub respondio ${reply.status}`);
      return parse(await reply.json());
    } catch (err) { lastError = err; }
  }
  throw lastError;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const entries = await Promise.all(Object.entries(SOURCES).map(async ([key, source]) => [key, await load(source)]));
    const out = Object.fromEntries(entries);
    if (!out.characters.length) throw new Error("El manifiesto de personajes llego vacio");   // no cachear datos rotos
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=86400");
    return res.status(200).json(out);
  } catch (err) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(502).json({ error: "No se pudo leer el manifiesto", detail: String(err?.message || err) });
  }
}
