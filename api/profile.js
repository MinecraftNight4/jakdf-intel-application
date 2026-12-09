// GET /api/profile            -> tu perfil
// GET /api/profile?user=<id>  -> el perfil de otro usuario (los perfiles son publicos)
// PUT /api/profile { unit, gear, save } -> guarda TU perfil (los tres textos de shared/profileCodec.js) (el usuario y su username salen del token, nunca del cuerpo)
// DELETE /api/profile         -> borra TU perfil (la fila entera: datos y username; ya no sale en la busqueda)
import { requireUser } from "./_lib/auth.js";
import { normalizeUsername, readProfile, syncUsername, writeProfile } from "./_lib/db.js";
import { packGear, packSave, packUnits, unpackGear, unpackSave, unpackUnits } from "../shared/profileCodec.js";

const avatarCache = new Map();           // id -> { hash, at } (por instancia)
const AVATAR_TTL_MS = 6 * 3600 * 1000;

/** Hash del avatar de cualquier usuario (la API de Discord lo da con el token del bot). null si no hay token o falla: se usa el avatar por defecto. */
async function avatarHash(userId, me) {
  if (userId === me.id) return me.avatar ?? null;
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) return null;
  const hit = avatarCache.get(userId);
  if (hit && Date.now() - hit.at < AVATAR_TTL_MS) return hit.hash;
  try {
    const reply = await fetch(`https://discord.com/api/v10/users/${userId}`, { headers: { Authorization: `Bot ${token}` }, signal: AbortSignal.timeout(4000) });
    if (!reply.ok) return null;
    const hash = (await reply.json()).avatar || null;
    avatarCache.set(userId, { hash, at: Date.now() });
    return hash;
  } catch { return null; }
}

const lastWrite = new Map();             // freno basico por usuario (por instancia)
const MIN_WRITE_GAP_MS = 2000;

export default async function handler(req, res) {
  const me = await requireUser(req, res);
  if (!me) return;
  try {
    if (req.method === "GET") {
      const wanted = typeof req.query.user === "string" ? req.query.user : me.id;
      if (!/^\d{5,25}$/.test(wanted)) return res.status(400).json({ error: "ID de usuario invalido" });
      const profile = await readProfile(wanted);
      let { username } = profile;
      // Al abrir tu propio perfil se mantiene al dia tu username (solo escribe si cambio).
      if (wanted === me.id && profile.edit > 0 && normalizeUsername(me.username) && username !== normalizeUsername(me.username)) {
        try { await syncUsername(me.id, me.username); username = normalizeUsername(me.username); } catch (err) { console.error("username sync:", err); }
      }
      // El perfil de otro jugador es publico y se puede guardar un minuto en el CDN; el tuyo nunca (acabas de editarlo).
      res.setHeader("Cache-Control", wanted === me.id ? "private, no-store" : "public, s-maxage=60, stale-while-revalidate=60");
      return res.status(200).json({ userId: wanted, unit: profile.unit, gear: profile.gear, save: profile.save, join: profile.join, edit: profile.edit, username, avatar: await avatarHash(wanted, me) });
    }
    if (req.method === "PUT") {
      if (Date.now() - (lastWrite.get(me.id) || 0) < MIN_WRITE_GAP_MS) return res.status(429).json({ error: "Demasiado rapido, espera un momento" });
      lastWrite.set(me.id, Date.now());
      const body = req.body || {};
      const text = (key, max) => (typeof body[key] === "string" && body[key].length <= max ? body[key] : null);
      let unit = text("unit", 4000), gear = text("gear", 6000), save = text("save", 12000);
      if (unit === null || gear === null || save === null) return res.status(400).json({ error: "Perfil invalido" });
      try {
        unit = packUnits(unpackUnits(unit));          // se vuelven a escribir en su forma canonica
        gear = packGear(unpackGear(gear));
        save = packSave(unpackSave(save));
      } catch {
        return res.status(400).json({ error: "Perfil invalido" });
      }
      await writeProfile(me.id, { unit, gear, save }, me.username);
      return res.status(200).json({ ok: true, unit, gear, save });
    }
    if (req.method === "DELETE") {
      lastWrite.delete(me.id);
      await writeProfile(me.id, {}, null);          // los tres textos vacios = borra la fila
      return res.status(200).json({ ok: true });
    }
    res.setHeader("Allow", "GET, PUT, DELETE");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    console.error("profile api:", err);
    return res.status(502).json({ error: "La base de datos no responde" });
  }
}
