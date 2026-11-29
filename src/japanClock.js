// Hora de Japon (JST, UTC+9 todo el año) y cuentas atras hasta los reinicios del juego.
const JST_MS = 9 * 3600 * 1000;
const DAY_MS = 86400 * 1000;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");

/** Proximo instante (ms) en que en Japon son las ``hour``:00; con ``weekday`` (0 = domingo), ese dia de la semana. */
export function nextReset(now, hour, weekday = null) {
  const jst = new Date(now + JST_MS);                              // los campos UTC de esta fecha son la hora de Japon
  let at = Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate(), hour) - JST_MS;
  if (weekday !== null) at += ((weekday - jst.getUTCDay() + 7) % 7) * DAY_MS;
  const step = weekday === null ? DAY_MS : 7 * DAY_MS;
  while (at <= now) at += step;
  return at;
}

/** "HH:MM:SS", o "Nd HH:MM:SS" si falta un dia o mas. */
export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const clock = `${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return d > 0 ? `${d}d ${clock}` : clock;
}

export function tokyoNow(now) {
  const jst = new Date(now + JST_MS);
  return {
    time: `${pad(jst.getUTCHours())}:${pad(jst.getUTCMinutes())}:${pad(jst.getUTCSeconds())}`,
    date: `${DAYS[jst.getUTCDay()]} ${jst.getUTCDate()} ${MONTHS[jst.getUTCMonth()]}`,
  };
}

export const RESETS = [
  { label: "Activity reset", hour: 4, weekday: null },
  { label: "Banner reset", hour: 12, weekday: null },
  { label: "Weekly reset", hour: 4, weekday: 1 },          // lunes
];

/** Abreviatura de la zona horaria local ("ARG" para Argentina; el resto, la que de el navegador, p. ej. "GMT-5"). */
export function localZoneName(date = new Date()) {
  let zone = "";
  try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch { /* sin Intl */ }
  if (/^America\/(Argentina\/|Buenos_Aires)/.test(zone)) return "ARG";
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZoneName: "short" }).formatToParts(date).find((p) => p.type === "timeZoneName");
    if (part) return part.value;
  } catch { /* sin Intl */ }
  return "LOCAL";
}

/** "Mon 04:00 JST" (``local`` falso) o ese mismo instante en la hora del dispositivo, p. ej. "Mon 16:00 ARG". */
export function formatResetTime(at, local = false) {
  if (!local) {
    const j = new Date(at + JST_MS);
    return `${DAYS[j.getUTCDay()]} ${pad(j.getUTCHours())}:${pad(j.getUTCMinutes())} JST`;
  }
  const d = new Date(at);
  return `${DAYS[d.getDay()]} ${pad(d.getHours())}:${pad(d.getMinutes())} ${localZoneName(d)}`;
}
