// Pantalla CALENDAR: lineas de tiempo por semanas (estilo ZZZ). Fechas en la zona horaria del usuario.
import { h, mount } from "../dom.js";
import { barColor, barSpan, buildWeeks, dayLabel, fmtDate, fmtFull, fmtTime, KINDS, normalize } from "../calendarModel.js";
import { icon } from "../icons.js";
import { fetchCalendar } from "../remote.js";
import { stopAllLoading, withLoading } from "../loading.js";
import { errorScreen } from "./error.js";
import { go, state } from "../state.js";
import { dialog, header, scrollbox, userChip } from "../ui.js";

const DAY_PX = 64;                                   // ancho de un dia en la linea de tiempo
const FILTERS = [["all", "SHOW ALL"], ["gacha", "GACHAS"], ["event", "EVENTS"]];

export async function calendarScreen(app) {
  mount(app, h("div", { class: "screen cal" }));
  let json;
  try {
    json = await withLoading(fetchCalendar());
  } catch (err) {
    stopAllLoading();
    return errorScreen(app, err, "Couldn't load the calendar.");
  }
  const items = normalize(json);
  const weeks = buildWeeks(Date.now());
  const from = weeks[0].start, to = weeks[weeks.length - 1].end;
  const total = weeks.length * 7 * DAY_PX;
  let filter = "all";
  const pos = (ms) => ((ms - from) / (to - from)) * total;

  // ---- cabecera de semanas (pestañas) ----
  const nowWeek = () => weeks.findIndex((w) => Date.now() >= w.start && Date.now() < w.end);
  const tabs = weeks.map((w, i) => {
    const last = new Date(w.days[6]);
    const btn = h("button", { class: "ctab", onClick: () => scrollToMs(w.start, true) },
      h("b", {}, `WEEK ${w.index}`), h("small", {}, `${fmtDate(w.start)}–${fmtDate(last.getTime())}`));
    btn.classList.toggle("now", i === nowWeek());
    return btn;
  });

  // ---- escala (semanas y dias) ----
  const ruler = h("div", { class: "cruler", style: `width:${total}px` },
    weeks.map((w) => h("div", { class: "cweek", style: `left:${pos(w.start)}px;width:${DAY_PX * 7}px` },
      w.days.map((d) => h("div", { class: `cday${new Date(d).toDateString() === new Date().toDateString() ? " today" : ""}`, style: `width:${DAY_PX}px` },
        h("b", {}, String(new Date(d).getDate())), h("small", {}, dayLabel(d)))))));
  const lines = h("div", { class: "clines", style: `width:${total}px` },
    Array.from({ length: weeks.length * 7 + 1 }, (_, i) => h("i", { class: i % 7 === 0 ? "wk" : "", style: `left:${i * DAY_PX}px` })));
  const rows = h("div", { class: "crows", style: `width:${total}px` });
  const nowLine = h("div", { class: "cnow" }, h("span", {}));
  const grid = h("div", { class: "cgrid", style: `width:${total}px` }, ruler, lines, rows, nowLine);
  const scroller = h("div", { class: "cscroll" }, grid);

  const empty = h("p", { class: "cempty" }, "Nothing scheduled here right now.");

  function paintRows() {
    const shown = items.filter(KINDS[filter]);
    rows.replaceChildren(...shown.map((item) => {
      const span = barSpan(item, from, to);
      if (!span) return null;
      const color = barColor(item);
      const left = span.left * total, width = span.width * total;
      const bar = h("button", { class: `cbar ${item.kind}${span.openStart ? " os" : ""}${span.openEnd ? " oe" : ""}`, style: `left:${left}px;width:${width}px;--c:${color}`,
        onClick: () => showItem(item), title: item.name },
        h("span", { class: "cname" }, item.name));
      const row = h("div", { class: "crow" }, bar);
      if (span.extWidth > 0) row.append(h("i", { class: "cext", style: `left:${left + width}px;width:${span.extWidth * total}px;--c:${color}` }));
      return row;
    }).filter(Boolean));
    if (!rows.children.length) rows.append(empty);
  }

  function showItem(item) {
    const line = (label, ms) => h("p", { class: "cline" }, h("b", {}, `${label}: `), ms ? fmtFull(ms) : "—");
    const unitNames = item.units.map((u) => state.byUuid?.get(u)).filter(Boolean).map((c) => `${c.prefix ? `${c.prefix} ` : ""}${c.name}`.trim());
    dialog(item.name, [
      line("Start", item.start), line(item.ext ? "Banner ends" : "Ends", item.end), item.ext ? line("Exchange ends", item.ext) : null,
      item.text ? h("p", { class: "cline" }, h("b", {}, "Info: "), item.text) : null,
      unitNames.length ? h("p", { class: "cline" }, h("b", {}, "Units: "), unitNames.join(", ")) : null,
      h("p", { class: "hint" }, "Times are shown in your time zone."),
    ].filter(Boolean), (close) => [h("button", { class: "btn", onClick: close }, "Close")]);
  }

  // ---- linea roja con la hora actual ----
  function tickNow() {
    const now = Date.now();
    nowLine.style.left = `${pos(now)}px`;
    nowLine.firstChild.textContent = `Today ${fmtDate(now)} ${dayLabel(now).slice(0, 2)} ${fmtTime(now)}`;
  }

  function scrollToMs(ms, smooth) {
    const left = Math.max(0, pos(ms) - 8);
    scroller.scrollTo({ left, behavior: smooth ? "smooth" : "auto" });
  }
  scroller.addEventListener("scroll", () => {
    const centre = from + ((scroller.scrollLeft + scroller.clientWidth / 2) / total) * (to - from);
    const at = weeks.findIndex((w) => centre >= w.start && centre < w.end);
    tabs.forEach((t, i) => t.classList.toggle("view", i === at));
  }, { passive: true });

  const filterBtns = FILTERS.map(([key, label]) => h("button", { class: "btn cfilter", onClick: () => { filter = key; paintFilters(); paintRows(); } }, label));
  const paintFilters = () => filterBtns.forEach((b, i) => b.classList.toggle("on", FILTERS[i][0] === filter));

  mount(app, h("div", { class: "screen cal" },
    header(() => go("home"), "CALENDAR", userChip(state.user)),
    h("div", { class: "cfilters" }, ...filterBtns),
    h("div", { class: "ctabs" }, ...tabs),
    scroller));
  paintFilters(); paintRows(); tickNow();
  scrollToMs(Math.max(from, Date.now() - 1.5 * 86_400_000), false);
  const timer = setInterval(() => { if (!grid.isConnected) clearInterval(timer); else tickNow(); }, 30_000);
}
