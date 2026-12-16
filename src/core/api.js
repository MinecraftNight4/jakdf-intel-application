import { TOOLS } from "../../shared/telemetryEvents.js";

let token = "";
export const setToken = (value) => { token = value; };

async function call(path, options = {}) {
  const reply = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(options.headers || {}) },
  });
  if (!reply.ok) {
    const body = await reply.json().catch(() => ({}));
    throw new Error(body.error || `Error ${reply.status}`);
  }
  return reply.json();
}

/** { userId, unit, gear, save, join, edit, username }. Sin argumento: tu propio perfil. */
export const getProfile = (userId) => call(`/api/profile${userId ? `?user=${encodeURIComponent(userId)}` : ""}`);
export const deleteProfile = () => call("/api/profile", { method: "DELETE" });
export const saveProfile = ({ unit, gear, save }) => call("/api/profile", { method: "PUT", body: JSON.stringify({ unit, gear, save }) });

export { fetchRoster as getRoster } from "./remote.js";

// Telemetria anonima: cuenta que herramienta se abre (squad, profile, calendar, articles) y nada mas.
// Va a /api/t con el mismo token de Discord que el resto; no se espera, no lanza y nunca bloquea la interfaz.
const TRACK_GAP_MS = 2000;
const lastTracked = new Map();
export function trackTool(tool) {
  try {
    if (!token || !TOOLS.includes(tool)) return;
    const now = Date.now();
    if (now - (lastTracked.get(tool) || 0) < TRACK_GAP_MS) return;    // evita dobles disparos
    lastTracked.set(tool, now);
    call("/api/t", { method: "POST", body: JSON.stringify({ tool }), keepalive: true }).catch(() => {});
  } catch { /* la telemetria no debe afectar a la Activity */ }
}

/** Sube una imagen PNG (Blob) y devuelve su URL efimera del CDN de Discord (para openShareMomentDialog). */
export async function uploadShareImage(blob) {
  const reply = await fetch("/api/share", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/octet-stream" },
    body: blob,
  });
  const body = await reply.json().catch(() => ({}));
  if (!reply.ok) throw new Error(body.error || `Error ${reply.status}`);
  return body.url;
}

// Cache de busquedas en el navegador: una misma busqueda no se repite y, si ya se busco un prefijo con pocos resultados,
// los de un prefijo mas largo salen de ahi sin pedir nada (por ejemplo "ali" -> "alic").
const SEARCH_LIMIT = 10;                 // maximo de resultados que devuelve el servidor
const SEARCH_TTL_MS = 120_000;
const searched = new Map();              // consulta (minuscula) -> { at, results }

export function searchCached(query, now = Date.now()) {
  const q = String(query).trim().replace(/^@/, "").toLowerCase();
  const exact = searched.get(q);
  if (exact && now - exact.at < SEARCH_TTL_MS) return exact.results;
  if (/^\d+$/.test(q)) return null;                       // los IDs solo se reutilizan tal cual
  for (let n = q.length - 1; n >= 2; n--) {                // un prefijo mas corto que cupo entero en una pagina
    const shorter = searched.get(q.slice(0, n));
    if (shorter && now - shorter.at < SEARCH_TTL_MS && shorter.results.length < SEARCH_LIMIT) {
      return shorter.results.filter((p) => String(p.username).toLowerCase().startsWith(q));
    }
  }
  return null;
}

/** Busca jugadores por username (prefijo) o por ID de Discord. Devuelve [{ userId, username }]. */
export async function searchProfiles(query) {
  const q = String(query).trim().replace(/^@/, "").toLowerCase();
  const known = searchCached(q);
  if (known) return known;
  const results = (await call(`/api/search?q=${encodeURIComponent(q)}`)).results;
  searched.set(q, { at: Date.now(), results });
  return results;
}

/** Noticias vigentes: [{ id, kind, text, url, image, expire }]. No necesita sesion. */
export async function getNews() {
  const reply = await fetch("/api/news");
  if (!reply.ok) throw new Error(`Error ${reply.status}`);
  return (await reply.json()).items;
}
