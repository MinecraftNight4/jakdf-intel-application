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

/** { userId, data, updatedAt, username }. Sin argumento: tu propio perfil. */
export const getProfile = (userId) => call(`/api/profile${userId ? `?user=${encodeURIComponent(userId)}` : ""}`);
export const saveProfile = (data) => call("/api/profile", { method: "PUT", body: JSON.stringify({ data }) });

export async function getRoster() {
  const reply = await fetch("/roster.json");
  if (!reply.ok) throw new Error("No se encontro roster.json (ejecuta `npm run sync` y sube los cambios)");
  return (await reply.json()).characters;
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
