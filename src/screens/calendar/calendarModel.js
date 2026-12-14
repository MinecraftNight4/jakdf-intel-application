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

/** ``extra_date`` -> ms ordenados y sin repetir; descarta lo que no cae dentro de la barra: ts < inicio o ts >= fin (si hay fin). */
export function eventMarks(extra, start, end) {
  const list = Array.isArray(extra) ? extra : [];
  const ms = list.map(sec).filter((t) => t && t >= start && (!end || t < end));
  return [...new Set(ms)].sort((a, b) => a - b);
}

/** Logo: URL https (formato actual), ``data:`` ya armado o base64 suelto (formato antiguo, se asume WebP). */
const logoUri = (v) => {
  if (!v) return "";
  const s = String(v);
  return /^(https:\/\/|data:)/.test(s) ? s : `data:image/webp;base64,${s}`;
};

/**
 * date.json (``{calendar:{gacha:[],event:[]}}``) -> barras en ms (0 = sin dato):
 * ``{id, kind, name, start, end, sep, marks, bannerEnd, eventEnd, storeEnd, units, gear, text, logo}``.
 * ``marks`` (solo eventos) = ``extra_date`` en ms: puntos de la linea (fases / TIMEGATE) que se dibujan dentro de la barra.
 * ``logos`` = {uuid: URL (o base64 antiguo)} de last.json, por si date.json no trae el logo de ese UUID.
 */
export function normalize(json, now = Date.now(), logos = {}) {
  const cal = json?.calendar && !Array.isArray(json.calendar) ? json.calendar : json || {};
  const items = [];
  for (const g of cal.gacha || []) {
    const bannerEnd = sec(g.banner_end), eventEnd = sec(g.event_end), store = sec(g.store_end);
    // Dos finales: sin event_end la linea llega a store_end y el separador es banner_end; con event_end llega a banner_end y el separador es event_end.
    const end = eventEnd ? bannerEnd || eventEnd : store || bannerEnd;
    const sep = eventEnd ? eventEnd : bannerEnd;
    if (!end) continue;
    const id = String(g.read_uuid);
    items.push({ id, kind: "gacha", name: g.read_name || "GACHA", start: sec(g.banner_start), end,
      sep: sep && sep < end ? sep : 0, marks: [], bannerEnd, eventEnd, storeEnd: store, units: g.list_unit || [], gear: g.list_gear || [], text: "",
      logo: logoUri(g.article_logo || logos[id]) });
  }
  for (const e of cal.event || []) {
    const id = String(e.article_uuid);
    const start = sec(e.start_date), end = e.expire_date > 0 ? sec(e.expire_date) : 0;
    items.push({ id, kind: "event", name: e.article_name || "EVENT", start,
      end, sep: 0, marks: eventMarks(e.extra_date, start, end), bannerEnd: 0, eventEnd: 0, storeEnd: 0, units: [], gear: [], text: e.extra_text || "",
      logo: logoUri(e.article_logo || logos[id]) });
  }
  return items.filter((i) => !i.end || i.end > now).sort((a, b) => (a.start || 0) - (b.start || 0) || (a.end || Infinity) - (b.end || Infinity));
}

/** last.json -> {logos: {uuid: URL}, future: [{id, uuid, ts, text, logo}]} (solo marcas que aun no llegaron). */
export function readLast(json, now = Date.now()) {
  const logos = {};
  for (const entry of Object.values(json?.news_list || {})) if (entry?.entry && entry.article_logo) logos[String(entry.entry)] = entry.article_logo;
  const raw = json?.calendar?.future;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const future = [];
  for (const f of list) {
    for (const d of f.display_list || []) {
      const ts = sec(d.timestamp);
      if (ts > now) future.push({ id: `${f.article_uuid}:${ts}`, uuid: String(f.article_uuid), ts, text: String(d.text || ""), logo: logoUri(f.article_logo) });
    }
  }
  return { logos, future: future.sort((a, b) => a.ts - b.ts) };
}

/** Color estable por barra: depende del id y de la fecha de fin (como pidio el usuario: unix + id de la noticia). */
export function barColor(item) {
  let hash = 2166136261;
  for (const ch of `${item.id}:${Math.floor(item.end / 1000)}`) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
  const hue = hash % 360;
  return `hsl(${hue} 62% ${item.kind === "gacha" ? 52 : 46}%)`;
}

/** Posicion de una barra dentro de la ventana: {left, width, sepAt, ticks} (0..1; ``sepAt`` = donde empieza la parte que se desvanece, 0..1 dentro de la barra; ``ticks`` = puntos de ``marks`` dentro de la barra, 0..1) o null si queda fuera. */
export function barSpan(item, from, to) {
  const s = item.start || from, e = item.end || to;
  if (e <= from || s >= to) return null;
  const left = fraction(s, from, to), right = fraction(e, from, to);
  const sepAt = item.sep && item.sep > s && item.sep < e ? (fraction(item.sep, from, to) - left) / Math.max(right - left, 1e-9) : 0;
  const span = Math.max(right - left, 1e-9);
  const ticks = (item.marks || []).filter((t) => t > s && t < e && t > from && t < to).map((t) => (fraction(t, from, to) - left) / span).filter((x) => x > 0 && x < 1);
  return { left, width: Math.max(0.004, right - left), sepAt: sepAt > 0 && sepAt < 1 ? sepAt : 0, ticks, openStart: !item.start, openEnd: !item.end };
}

/** Cuantas semanas hay que dibujar: desde 1 semana antes de la actual hasta 1 semana despues de lo ultimo listado (max 12). */
export function weekCount(now, ms = [], max = 12) {
  const first = weekStart(now) - 7 * DAY_MS;
  const last = Math.max(weekStart(now) + 7 * DAY_MS, ...ms.filter(Boolean).map((m) => weekStart(m) + 7 * DAY_MS));
  return Math.min(max, Math.max(3, Math.round((last - first) / (7 * DAY_MS)) + 1));
}

/** Semana ISO del anio (1..53). */
export function isoWeek(ms) {
  const d = new Date(ms); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - week1) / DAY_MS - 3 + ((week1.getDay() + 6) % 7)) / 7);
}

/** Los 3 botones de semana (indices) segun la semana que se esta viendo; nunca salen del rango. */
export function visibleWeeks(center, total, size = 3) {
  const n = Math.min(size, total);
  const first = Math.min(Math.max(center - Math.floor(n / 2), 0), total - n);
  return Array.from({ length: n }, (_, i) => first + i);
}

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
export const dayLabel = (ms) => DAYS[(new Date(ms).getDay() + 6) % 7];
const p2 = (n) => String(n).padStart(2, "0");
export const fmtDate = (ms) => { const d = new Date(ms); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`; };
export const fmtTime = (ms) => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
export const fmtFull = (ms) => `${fmtDate(ms)}/${new Date(ms).getFullYear()} ${dayLabel(ms)} ${fmtTime(ms)}`;

/** "Friday, December 4 2026 00:00" en la zona horaria del usuario. */
export function fmtLong(ms) {
  const d = new Date(ms);
  const head = d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  return `${head} ${d.getFullYear()} ${fmtTime(ms)}`;
}

/** "in 2d 3h 5m" / "2d 3h ago" / "now". */
export function timerText(ms, now = Date.now()) {
  const diff = Math.abs(ms - now), mins = Math.floor(diff / 60_000);
  if (mins < 1) return "now";
  const d = Math.floor(mins / 1440), hh = Math.floor((mins % 1440) / 60), m = mins % 60;
  const body = [d && `${d}d`, (d || hh) && `${hh}h`, !d && `${m}m`].filter(Boolean).join(" ");
  return ms >= now ? `in ${body}` : `${body} ago`;
}
