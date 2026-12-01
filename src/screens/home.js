import { getNews } from "../api.js";
import { openCredits } from "../credits.js";
import { h, mount } from "../dom.js";
import { icon } from "../icons.js";
import { RESETS, formatCountdown, formatResetTime, nextReset, tokyoNow } from "../japanClock.js";
import { newsCarousel, newsPlaceholder } from "../news.js";
import { go, state } from "../state.js";
import { scrollbox, userChip } from "../ui.js";

/** Cuadro con la hora de Tokio y las cuentas atras de los reinicios (se actualiza cada segundo). */
function japanBox() {
  const clock = h("strong", { class: "jtime" });
  const date = h("small", {});
  const rows = RESETS.map((reset) => ({ reset, left: h("b", {}), when: h("small", {}) }));
  let local = false;                                           // al tocar el cuadro se alterna Japon <-> hora local
  const el = h("section", { class: "japan", role: "button", tabindex: "0", title: "Tap to switch between Japan time and your local time",
    "aria-label": "Japan time (tap to switch time zone)", onClick: () => { local = !local; tick(); },
    onKeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); local = !local; tick(); } } },
    h("div", { class: "jhead" }, h("span", { class: "jtitle" }, "JAPAN · TOKYO"), date, clock),
    h("div", { class: "jrows" }, rows.map(({ reset, left, when }) => h("div", { class: "jrow" },
      h("span", {}, `${reset.label}:`), left, when))));
  const tick = () => {
    const now = Date.now(), jst = tokyoNow(now);
    clock.textContent = `${jst.time} JST`;
    date.textContent = jst.date;
    for (const { reset, left, when } of rows) {
      const at = nextReset(now, reset.hour, reset.weekday);
      left.textContent = formatCountdown(at - now);
      when.textContent = formatResetTime(at, local);
    }
  };
  tick();
  const timer = setInterval(() => { if (!el.isConnected) clearInterval(timer); else tick(); }, 1000);
  return el;
}

export function homeScreen(app) {
  const newsSlot = h("div", { class: "newsslot" }, newsPlaceholder("Loading news…"));
  const tile = (cls, ico, text, route) => h("button", { class: `tile ${cls}`, onClick: () => go(route) }, icon(ico), h("span", { class: "mq" }, h("span", { class: "mq-in" }, text)));
  mount(app, h("div", { class: "screen home" },
    h("h1", { class: "brand" }, h("span", {}, "JAKDF"), h("small", {}, "INTEL")),
    h("div", { class: "top" }, newsSlot, japanBox()),
    scrollbox(h("div", { class: "tools" },
      tile("squad", "strategy", "SQUAD BUILDER", "squad"),
      tile("profile", "assignment_ind", "PROFILE", "profile"),
      tile("calendar", "calendar_month", "CALENDAR", "calendar")), "fill"),
    h("footer", {}, h("button", { class: "big small credit", title: "Credits and changelog", onClick: openCredits }, `v${__APP_VERSION__} · ${__APP_BUILD__}`), userChip(state.user))));

  // Las noticias llegan despues: si fallan o no hay ninguna vigente se queda el cuadro vacio (el diseño no salta).
  const showNews = (items) => {
    if (!newsSlot.isConnected) return;
    const carousel = newsCarousel(items);
    if (!carousel) return newsSlot.replaceChildren(newsPlaceholder("No news right now"));
    carousel.addEventListener("expired", () => showNews(items));
    newsSlot.replaceChildren(carousel);
  };
  getNews().then(showNews).catch((err) => {
    console.warn("Noticias no disponibles:", err);
    if (newsSlot.isConnected) newsSlot.replaceChildren(newsPlaceholder("News aren't available"));
  });
}
