// Pantalla CALENDAR: lineas de tiempo por semanas (estilo ZZZ). Fechas en la zona horaria del usuario.
import { h, mount } from "../../ui/dom.js";
import { barColor, barSpan, buildWeeks, dayLabel, fmtDate, fmtLong, fmtTime, isoWeek, normalize, readLast, timerText, visibleWeeks, weekCount } from "./calendarModel.js";
import { icon } from "../../ui/icons.js";
import { fetchCalendar, fetchLast, remote } from "../../core/remote.js";
import { prefGet, prefSet } from "../../core/prefs.js";
import { errorScreen } from "../error/error.js";
import { startLoading } from "../../ui/loading.js";
import { go } from "../../core/state.js";
import { dialog, header, zoomImage } from "../../ui/ui.js";

const DAY_PX = 64;                                   // ancho de un dia en la linea de tiempo
const ROW_H = 52;
const COOLDOWN = 60_000;                             // el refresco manual se permite como maximo 1 vez por minuto
const FILTERS = [["event", "Events"], ["gacha", "Gachas"], ["future", "Upcoming"]];
const NOTE = "ℹ️ The date is from your timezone, not from Japan.";

const logoBox = (src, zoom = false) => {
  const url = src ? remote(src) : "";                 // las URL de imagen pasan por el proxy de Discord (/tw, /kj8)
  const box = h("div", { class: `dlogo${zoom && url ? " zoom" : ""}`, onClick: zoom && url ? () => zoomImage(url) : null },
    url ? h("img", { src: url, alt: "" }) : icon("broken_image"));
  box.querySelector("img")?.addEventListener("error", () => box.replaceWith(logoBox("")), { once: true });   // URL firmada caducada: icono vacio, sin zoom
  return box;
};
const listLines = (label, list) => [h("p", { class: "dl" }, label), ...list.map((t) => h("p", { class: "dv" }, `- ${t}`))];
const when = (ms, now = Date.now()) => (ms ? `${fmtLong(ms)} (🕒 ${timerText(ms, now)})` : "Not announced");
const field = (label, ms) => [h("p", { class: "dl" }, label), h("p", { class: "dv" }, when(ms))];

/** Texto de roadmap ("  - `CAMPAIGN` Nombre") -> lista con la etiqueta resaltada. */
function roadmapList(text) {
  return String(text).split("\n").map((l) => l.replace(/^\s*[-*]\s*/, "").trim()).filter(Boolean).map((line) => {
    const m = /^`([^`]+)`\s*(.*)$/.exec(line);
    return h("p", { class: "li" }, "• ", m ? [h("b", { class: "tag" }, m[1]), ` ${m[2]}`] : line);
  });
}

function itemDialog(item) {
  const body = [];
  if (item.kind === "gacha") {
    body.push(...field("Release:", item.start));
    if (item.eventEnd) body.push(...field("Event availability:", item.eventEnd));
    body.push(...field("Banner availability:", item.bannerEnd));
    if (item.storeEnd) body.push(...field("Exchange availability:", item.storeEnd));
    body.push(h("p", { class: "hint" }, NOTE));
    const units = item.units.map((u) => String(u).trim()).filter(Boolean), gear = item.gear.map((g) => String(g).trim()).filter(Boolean);
    if (units.length || gear.length) body.push(h("hr", {}));
    if (units.length) body.push(...listLines("Featured characters:", units));
    if (gear.length) body.push(...listLines("Featured weapons:", gear));
  } else {
    body.push(...field("Release:", item.start), ...field("Departs:", item.end));
    if (item.text) body.push(h("p", { class: "dl" }, "Important:"), h("p", { class: "dv" }, item.text));
    body.push(h("p", { class: "hint" }, NOTE));
  }
  dialog(item.name, body, (close) => [h("button", { class: "btn", onClick: close }, "Close")], { head: logoBox(item.logo, true), cls: "left" });
}

function futureDialog(f) {
  dialog("ROADMAP SCHEDULE", [
    logoBox(f.logo, true),
    h("p", { class: "dl" }, `Coming on ${when(f.ts)}:`),
    ...roadmapList(f.text),
    h("p", { class: "hint" }, NOTE),
  ], (close) => [h("button", { class: "btn", onClick: close }, "Close")], { cls: "left" });
}

export async function calendarScreen(app) {
  mount(app, h("div", { class: "screen cal" }));
  let data = { items: [], future: [] }, fetchedAt = 0;
  const savedFilters = prefGet("calendar.filters", null);
  const on = { event: true, gacha: true, future: true };
  if (savedFilters && typeof savedFilters === "object") {
    for (const key of Object.keys(on)) if (typeof savedFilters[key] === "boolean") on[key] = savedFilters[key];
  }

  async function load() {
    const [cal, last] = await Promise.all([fetchCalendar(), fetchLast().catch(() => ({}))]);
    const info = readLast(last);
    data = { items: normalize(cal, Date.now(), info.logos), future: info.future };
    fetchedAt = Date.now();
  }
  const stopLoading = startLoading({ delay: 0 });                     // pantalla de carga mientras se baja el calendario
  try { await load(); } catch (err) { stopLoading(); return errorScreen(app, err, "Couldn't load the calendar."); }
  stopLoading();

  let weeks, from, to, total;
  const pos = (ms) => ((ms - from) / (to - from)) * total;
  const ruler = h("div", { class: "cruler" });
  const lines = h("div", { class: "clines" });
  const rows = h("div", { class: "crows" });
  const nowLine = h("div", { class: "cnow" }, h("span", {}));
  const grid = h("div", { class: "cgrid" }, ruler, lines, rows, nowLine);
  const scroller = h("div", { class: "cscroll" }, grid);
  const weekRow = h("div", { class: "cweeks" });

  function layout() {
    const now = Date.now();
    const marks = [...data.items.flatMap((i) => [i.end, i.start]), ...data.future.map((f) => f.ts)];
    weeks = buildWeeks(now, weekCount(now, marks));
    from = weeks[0].start; to = weeks[weeks.length - 1].end; total = weeks.length * 7 * DAY_PX;
    grid.style.width = `${total}px`;
    // Todo se posiciona con la misma funcion (dia * DAY_PX): regla y cuadricula no se desfasan.
    const todayKey = new Date(now).toDateString();
    const days = weeks.flatMap((w) => w.days);
    ruler.replaceChildren(...days.map((d, i) => h("div", { class: `cday${i % 7 === 0 ? " wk" : ""}${new Date(d).toDateString() === todayKey ? " today" : ""}`, style: `left:${i * DAY_PX}px;width:${DAY_PX}px` },
      h("b", {}, String(new Date(d).getDate())), h("small", {}, dayLabel(d)))));
    lines.replaceChildren(...Array.from({ length: days.length + 1 }, (_, i) => h("i", { class: i % 7 === 0 ? "wk" : "", style: `left:${i * DAY_PX}px` })));
    paintRows(); tickNow(); selected = Math.min(selected, weeks.length - 1); paintWeeks(true);
  }

  function paintRows() {
    const now = Date.now();
    const out = [];
    for (const item of data.items) {
      if (!on[item.kind]) continue;
      const span = barSpan(item, from, to);
      if (!span) continue;
      const left = span.left * total, width = span.width * total;
      const style = `left:${left}px;width:${width}px;--c:${barColor(item)}${span.sepAt ? `;--sep:${(span.sepAt * 100).toFixed(2)}%` : ""}`;
      const bar = h("button", { class: `cbar ${item.kind}${span.sepAt ? " fade" : ""}${span.openStart ? " os" : ""}${span.openEnd ? " oe" : ""}`, style, title: item.name, onClick: () => itemDialog(item) },
        ...span.ticks.map((x) => h("i", { class: "ctick", style: `left:${(x * 100).toFixed(3)}%` })),
        h("span", { class: "cinner" }, logoBox(item.logo), h("span", { class: "cname" }, item.name)),
        span.sepAt ? h("i", { class: "csepl" }) : null);
      out.push(h("div", { class: "crow" }, bar));
    }
    if (on.future) {
      const groups = new Map();
      for (const f of data.future) if (f.ts > now) (groups.get(f.uuid) || groups.set(f.uuid, []).get(f.uuid)).push(f);
      for (const list of groups.values()) {
        out.push(h("div", { class: "crow" }, ...list.filter((f) => f.ts >= from && f.ts <= to).map((f) =>
          h("button", { class: "cfut", style: `left:${pos(f.ts) - 19}px`, title: "Upcoming", onClick: () => futureDialog(f) }, icon("event_busy")))));
      }
    }
    rows.replaceChildren(...(out.length ? out : [h("p", { class: "cempty" }, "Nothing scheduled here right now.")]));
  }

  // ---- 3 botones de semana (numero de semana del anio) ----
  // La semana SELECCIONADA manda: al abrir es la actual (boton del medio); los botones se reparten alrededor de ella y, si es el tope
  // (primera o ultima semana), queda seleccionado el de la izquierda o el de la derecha. Al desplazar a mano se sigue la semana de la izquierda.
  let selected = 0, shownKey = "", locked = false, lockTimer = 0;
  const currentIndex = () => Math.max(0, weeks.findIndex((w) => Date.now() >= w.start && Date.now() < w.end));
  function paintWeeks(force = false) {
    const key = `${selected}:${weeks.length}`;
    if (!force && key === shownKey) return;
    shownKey = key;
    const now = Date.now();
    weekRow.replaceChildren(...visibleWeeks(selected, weeks.length).map((i) => {
      const w = weeks[i], current = now >= w.start && now < w.end;
      return h("button", { class: `abtn wk${current ? " now" : ""}${i === selected ? " view" : ""}`, onClick: () => select(i, true) },
        h("b", {}, `Week ${isoWeek(w.start)}`), h("small", {}, `${fmtDate(w.start)} - ${fmtDate(w.days[6])}`));
    }));
  }
  function select(i, smooth) {
    selected = i;
    locked = true; clearTimeout(lockTimer); lockTimer = setTimeout(() => { locked = false; }, smooth ? 800 : 100);
    scrollToMs(weeks[i].start, smooth);
    paintWeeks();
  }
  const scrollToMs = (ms, smooth) => scroller.scrollTo({ left: Math.max(0, pos(ms)), behavior: smooth ? "smooth" : "auto" });
  let frame = 0;
  scroller.addEventListener("scroll", () => {
    if (locked) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      const at = scroller.scrollLeft >= max - 2 ? weeks.length - 1 : scroller.scrollLeft <= 2 ? 0
        : weeks.findIndex((w) => from + ((scroller.scrollLeft + DAY_PX / 2) / total) * (to - from) < w.end);
      if (at >= 0 && at !== selected) { selected = at; paintWeeks(); }
    });
  }, { passive: true });

  // ---- linea roja con la fecha y hora actuales ----
  function tickNow() {
    const now = Date.now();
    nowLine.style.left = `${pos(now)}px`;
    nowLine.firstChild.textContent = `Today ${fmtDate(now)} ${dayLabel(now).slice(0, 2)} ${fmtTime(now)}`;
  }

  // ---- filtros y refresco ----
  const filterBtns = FILTERS.map(([key, label]) => h("button", { class: "btn cfilter", onClick: () => { on[key] = !on[key]; prefSet("calendar.filters", on); paintFilters(); paintRows(); } }, label));
  const paintFilters = () => filterBtns.forEach((b, i) => b.style.setProperty("--c", on[FILTERS[i][0]] ? "#00ff40" : "#2c4532"));
  const refresh = h("button", { class: "abtn refresh", onClick: async () => {
    if (Date.now() - fetchedAt < COOLDOWN) return;
    refresh.disabled = true;
    try { await load(); layout(); } catch { /* se queda con los datos anteriores */ }
    paintRefresh();
  } });
  function paintRefresh() {
    const age = Math.floor((Date.now() - fetchedAt) / 60_000);
    refresh.textContent = `Refresh - ${age < 1 ? "now" : `${age}m`}`;
    refresh.disabled = Date.now() - fetchedAt < COOLDOWN;
  }

  mount(app, h("div", { class: "screen cal" },
    header(() => go("home"), "CALENDAR", refresh),
    h("div", { class: "cfilters" }, ...filterBtns),
    weekRow, scroller));
  paintFilters(); paintRefresh(); layout();
  select(currentIndex(), false); paintWeeks(true);
  const timer = setInterval(() => {
    if (!grid.isConnected) return clearInterval(timer);
    tickNow(); paintRefresh();
    if (data.future.some((f) => f.ts <= Date.now())) { data.future = data.future.filter((f) => f.ts > Date.now()); paintRows(); }   // las marcas cumplidas desaparecen
  }, 15_000);
}
