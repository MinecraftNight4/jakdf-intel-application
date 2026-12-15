// Lista blanca de telemetría de la Activity. La usan el cliente Y api/t.js.
// Regla: aquí solo caben valores de un conjunto cerrado. Nada de texto libre,
// IDs de usuario, de servidor, de artículo, de build ni de perfil.

export const TOOLS = Object.freeze(['squad', 'profile', 'calendar', 'articles']);

const MAX_BODY_CHARS = 200;

/**
 * Valida el cuerpo recibido y devuelve el evento a reenviar, o null si no es válido.
 * Cualquier clave extra del cuerpo se descarta: solo se reenvía `tool`.
 */
export function parseToolEvent(body) {
  let data = body;
  if (typeof data === 'string') {
    if (data.length > MAX_BODY_CHARS) return null;
    try { data = JSON.parse(data); } catch { return null; }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const tool = data.tool;
  if (typeof tool !== 'string' || !TOOLS.includes(tool)) return null;
  return { event: 'tool_opened', props: { tool } };
}
