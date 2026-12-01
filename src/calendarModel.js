// Logica pura del calendario (sin DOM): normaliza date.json, reparte las semanas y calcula posiciones.
// Todas las fechas de date.json son unix en segundos (UTC); aqui se muestran en la zona horaria del usuario.
export const DAY_MS = 86_400_000;
export const WEEKS = 6;

/** Lunes 00:00 (hora local) de la semana de ``ms``. */
export function weekStart(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

/** Seis semanas: la anterior a la actual, la actual y las siguientes. Cada una con sus 7 dias. */
export function buildWeeks(now, count = WEEKS) {
  const first = new Date(weekStart(now));
  first.setDate(first.getDate() - 7);
  return Array.from({ length: count }, (_, w) => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(first); d.setDate(first.getDate() + w * 7 + i);
      return d.getTime();
    });
    const end = new Date(days[6]); end.setDate(end.getDate() + 1);
    return { index: w + 1, start: days[0], end: end.getTime(), days };
  });
}

/** Posicion 0..1 de ``ms`` dentro de la ventana [from, to] (se recorta a los bordes). */
export const fraction = (ms, from, to) => Math.min(1, Math.max(0, (ms - from) / (to - from)));

const sec = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) * 1000 : 0);

/** date.json (``{calendar:{gacha:[],event:[]}}``) -> barras ``{id, kind, name, start, end, ext, units, text}`` (ms; 0 = sin dato). */
export function normalize(json, now = Date.now()) {
  const cal = json?.calendar && !Array.isArray(json.calendar) ? json.calendar : json || {};
  const items = [];
  for (const g of cal.gacha || []) {
    const end = Math.max(sec(g.banner_end), sec(g.event_end));
    const store = sec(g.store_end);
    if (!end && !store) continue;
    items.push({ id: String(g.read_uuid), kind: "gacha", name: g.read_name || "GACHA", start: sec(g.banner_start),
      end: end || store, ext: store > end && end ? store : 0, units: g.list_unit || [], text: "" });
  }
  for (const e of cal.event || []) {
    items.push({ id: String(e.article_uuid), kind: "event", name: e.article_name || "EVENT", start: sec(e.start_date),
      end: e.expire_date > 0 ? sec(e.expire_date) : 0, ext: 0, units: [], text: e.extra_text || "" });
  }
  return items.filter((i) => !i.end || i.end > now).sort((a, b) => (a.start || 0) - (b.start || 0) || (a.end || Infinity) - (b.end || Infinity));
}

/** Color estable por barra: depende del id y de la fecha de fin (como pidio el usuario: unix + id de la noticia). */
export function barColor(item) {
  let hash = 2166136261;
  for (const ch of `${item.id}:${Math.floor(item.end / 1000)}`) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
  const hue = hash % 360;
  return `hsl(${hue} 62% ${item.kind === "gacha" ? 52 : 46}%)`;
}

/** Posicion de una barra dentro de la ventana: {left, width} en 0..1, o null si queda fuera. Sin inicio -> desde el borde izquierdo; sin fin -> hasta el derecho. */
export function barSpan(item, from, to) {
  const s = item.start || from, e = item.end || to;
  const last = item.ext || e;
  if (last <= from || s >= to) return null;
  const left = fraction(s, from, to);
  return { left, width: Math.max(0.004, fraction(e, from, to) - left), extWidth: item.ext ? fraction(item.ext, from, to) - fraction(e, from, to) : 0,
    openStart: !item.start, openEnd: !item.end };
}

export const KINDS = { all: () => true, gacha: (i) => i.kind === "gacha", event: (i) => i.kind === "event" };

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const dayLabel = (ms) => DAYS[(new Date(ms).getDay() + 6) % 7];
const p2 = (n) => String(n).padStart(2, "0");
export const fmtDate = (ms) => { const d = new Date(ms); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`; };
export const fmtTime = (ms) => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
export const fmtFull = (ms) => `${fmtDate(ms)}/${new Date(ms).getFullYear()} ${dayLabel(ms)} ${fmtTime(ms)}`;
