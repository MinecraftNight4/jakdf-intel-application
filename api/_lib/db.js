// Turso, solo desde el servidor. Los tokens viven en variables de entorno de Vercel, nunca en el navegador.
import { createClient } from "@tursodatabase/serverless/compat";

const clients = {};

function client(write) {
  const key = write ? "write" : "read";
  if (!clients[key]) {
    clients[key] = createClient({
      url: process.env.TURSO_DATABASE_URL,
      authToken: (write ? process.env.TURSO_AUTH_TOKEN : process.env.TURSO_READ_TOKEN || process.env.TURSO_AUTH_TOKEN),
    });
  }
  return clients[key];
}

// Los IDs de Discord no caben en un Number de JavaScript: viajan como texto y la base los convierte.
const ID = "CAST(? AS INTEGER)";

// Tabla ``profiles`` (la crea el bot; la Activity tambien la crea si falta):
//   user_id, username (minuscula, con indice: busqueda), data_unit, data_gear, data_save (textos de shared/profileCodec.js),
//   calendar_join (cuando el jugador guardo datos por primera vez), calendar_edit (ultima edicion real). Fechas = segundos unix.
// La tabla vieja (columnas ``data`` y ``updated_at``) se pasa UNA vez con migrate_profiles.py del bot: aqui no se convierte nada.
let schemaReady = null;
async function ensureSchema() {
  schemaReady ??= (async () => {
    try {
      const db = client(true);
      const info = await db.execute("PRAGMA table_info(profiles)");
      const columns = (info.rows ?? info).map((row) => String(row.name ?? row[1]));
      if (columns.includes("data") && !columns.includes("data_unit")) {
        throw new Error("la base tiene el formato viejo: ejecuta migrate_profiles.py (bot) antes de usar la Activity");
      }
      if (!columns.length) {
        await db.execute("CREATE TABLE IF NOT EXISTS profiles (user_id INTEGER PRIMARY KEY, username TEXT, data_unit TEXT NOT NULL DEFAULT '', " +
          "data_gear TEXT NOT NULL DEFAULT '', data_save TEXT NOT NULL DEFAULT '', calendar_join INTEGER NOT NULL DEFAULT 0, calendar_edit INTEGER NOT NULL DEFAULT 0)");
      }
      await db.execute("CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles(username)");
      return true;
    } catch (err) {
      console.error("schema:", err);
      schemaReady = null;                                      // se reintenta en la proxima peticion
      throw err;
    }
  })();
  return schemaReady;
}

export const normalizeUsername = (name) => String(name ?? "").trim().toLowerCase().slice(0, 64) || null;

const EMPTY = { unit: "", gear: "", save: "", join: 0, edit: 0, username: null };

/** { unit, gear, save, join, edit, username }. Sin fila: textos vacios y fechas 0. */
export async function readProfile(userId) {
  await ensureSchema();
  const result = await client(false).execute(
    `SELECT data_unit, data_gear, data_save, calendar_join, calendar_edit, username FROM profiles WHERE user_id = ${ID}`, [String(userId)]);
  const row = (result.rows ?? result)[0];
  if (!row) return { ...EMPTY };
  const at = (name, i) => row[name] ?? row[i];
  return { unit: String(at("data_unit", 0) ?? ""), gear: String(at("data_gear", 1) ?? ""), save: String(at("data_save", 2) ?? ""),
    join: Number(at("calendar_join", 3) ?? 0), edit: Number(at("calendar_edit", 4) ?? 0), username: at("username", 5) ?? null };
}

/** Pone el nombre en una fila que ya existe. Si ya es ese, no cambia ninguna fila (no cuenta como escritura). */
export async function syncUsername(userId, username) {
  const name = normalizeUsername(username);
  if (!name) return;
  await ensureSchema();
  await client(true).execute(`UPDATE profiles SET username = ? WHERE user_id = ${ID} AND username IS NOT ?`, [name, String(userId), name]);
}

/** Guarda el perfil (1 fila). Los tres textos vacios = borra la fila. Si nada cambia, la base no escribe. */
export async function writeProfile(userId, { unit = "", gear = "", save = "" } = {}, username = null) {
  await ensureSchema();
  const db = client(true);
  if (!unit && !gear && !save) {
    await db.execute(`DELETE FROM profiles WHERE user_id = ${ID}`, [String(userId)]);
    return;
  }
  const now = Math.floor(Date.now() / 1000);
  await db.execute(
    `INSERT INTO profiles(user_id, username, data_unit, data_gear, data_save, calendar_join, calendar_edit) VALUES(${ID}, ?, ?, ?, ?, ?, ?) ` +
      "ON CONFLICT(user_id) DO UPDATE SET data_unit=excluded.data_unit, data_gear=excluded.data_gear, data_save=excluded.data_save, " +
      "calendar_join=CASE WHEN profiles.calendar_join > 0 THEN profiles.calendar_join ELSE excluded.calendar_join END, " +
      "calendar_edit=CASE WHEN profiles.data_unit != excluded.data_unit OR profiles.data_gear != excluded.data_gear OR profiles.data_save != excluded.data_save " +
      "THEN excluded.calendar_edit ELSE profiles.calendar_edit END, " +
      "username=COALESCE(excluded.username, profiles.username) " +
      "WHERE profiles.data_unit != excluded.data_unit OR profiles.data_gear != excluded.data_gear OR profiles.data_save != excluded.data_save " +
      "OR profiles.username IS NOT COALESCE(excluded.username, profiles.username)",
    [String(userId), normalizeUsername(username), unit, gear, save, now, now],
  );
}

/** Jugadores cuyo username empieza por ``prefix`` (ya en minusculas). Lee solo las filas que coinciden. */
export async function searchUsernames(prefix, limit = 10) {
  await ensureSchema();
  const result = await client(false).execute(
    "SELECT CAST(user_id AS TEXT) AS id, username FROM profiles WHERE username >= ? AND username < ? ORDER BY username LIMIT ?",
    [prefix, `${prefix}\uffff`, limit],
  );
  return (result.rows ?? result).map((row) => ({ userId: String(row.id ?? row[0]), username: String(row.username ?? row[1]) }));
}

/** Busqueda exacta por ID de Discord. */
export async function findById(userId) {
  const { unit, gear, save, username } = await readProfile(userId);
  return unit || gear || save ? { userId: String(userId), username } : null;
}
