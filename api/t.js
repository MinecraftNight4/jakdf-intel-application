// POST /api/t  { "tool": "squad" | "profile" | "calendar" | "articles" }
// Reenvía un evento anónimo a PostHog. No guarda nada y no devuelve datos.
//
// Variables de entorno (Vercel):
//   POSTHOG_KEY   token del proyecto (ph_...). Si falta, la telemetría queda apagada.
//   POSTHOG_HOST  opcional. Por defecto US; para EU: https://eu.i.posthog.com
import { parseToolEvent } from '../shared/telemetryEvents.js';

const DEFAULT_HOST = 'https://us.i.posthog.com';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).end();
  }

  const key = process.env.POSTHOG_KEY;
  if (!key) return res.status(204).end(); // telemetría desactivada

  const ev = parseToolEvent(req.body);
  if (!ev) return res.status(400).end();

  const host = (process.env.POSTHOG_HOST || DEFAULT_HOST).replace(/\/+$/, '');
  try {
    await fetch(`${host}/i/v0/e/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: key,
        event: ev.event,
        distinct_id: 'anon', // el mismo para todos: no hay forma de seguir a nadie
        properties: {
          $process_person_profile: false, // evento anónimo, sin perfil de persona
          $geoip_disable: true,
          app: 'activity',
          ...ev.props,
        },
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // La telemetría nunca debe afectar a la Activity: se ignora cualquier fallo.
  }
  return res.status(204).end();
}
