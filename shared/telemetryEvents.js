// Telemetria anonima de la Activity. La usan el cliente (src/core/api.js), api/t.js y scripts/telemetry-24h.mjs.
// Regla: aqui solo caben valores de un conjunto cerrado. Nada de texto libre,
// IDs de usuario, de servidor, de articulo, de build ni de perfil.

export const TOOLS = Object.freeze(["squad", "profile", "calendar", "articles"]);

const MAX_BODY_CHARS = 200;

/** Valida el cuerpo recibido y devuelve { tool } o null. Cualquier clave extra se descarta. */
export function parseToolEvent(body) {
  let data = body;
  if (typeof data === "string") {
    if (data.length > MAX_BODY_CHARS) return null;
    try { data = JSON.parse(data); } catch { return null; }
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const tool = data.tool;
  if (typeof tool !== "string" || !TOOLS.includes(tool)) return null;
  return { tool };
}

// Un hash de Redis por hora UTC: t:2026-12-16T03 -> { squad: 5, calendar: 2, ... }
export function hourKey(date = new Date()) {
  return `t:${date.toISOString().slice(0, 13)}`;
}

/** Las ultimas `hours` claves horarias, de la mas reciente a la mas antigua. */
export function lastHourKeys(hours = 24, now = new Date()) {
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours());
  return Array.from({ length: hours }, (_, i) => hourKey(new Date(base - i * 3_600_000)));
}

/**
 * Suma los resultados de varios HGETALL (formato REST de Upstash: lista plana [campo, valor, ...] o un objeto)
 * y devuelve { herramienta: total }. Ignora cualquier campo que no este en la lista blanca.
 */
export function aggregate(results) {
  const totals = Object.fromEntries(TOOLS.map((t) => [t, 0]));
  for (const item of results) {
    const raw = item && typeof item === "object" && !Array.isArray(item) && "result" in item ? item.result : item;
    let pairs = [];
    if (Array.isArray(raw)) {
      for (let i = 0; i + 1 < raw.length; i += 2) pairs.push([raw[i], raw[i + 1]]);
    } else if (raw && typeof raw === "object") {
      pairs = Object.entries(raw);
    }
    for (const [field, value] of pairs) {
      if (field in totals) totals[field] += Number(value) || 0;
    }
  }
  return totals;
}
