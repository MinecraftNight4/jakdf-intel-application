// Telemetría anónima de la Activity: cuenta qué herramienta se abre, nada más.
// Uso: trackTool('squad') al abrir la pantalla. No se await-ea y nunca lanza.
import { TOOLS } from '../../shared/telemetryEvents.js';

const DEBOUNCE_MS = 2000;
const lastSent = new Map();

export function trackTool(tool) {
  try {
    if (!TOOLS.includes(tool)) return;
    const now = Date.now();
    if (now - (lastSent.get(tool) || 0) < DEBOUNCE_MS) return; // evita dobles disparos
    lastSent.set(tool, now);
    // Ajustar la URL si core/api.js usa un prefijo (p. ej. /.proxy/api/t en Discord).
    fetch('/api/t', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* sin efectos en la UI */
  }
}
