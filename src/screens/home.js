import { getNews } from "../api.js";
import { h, mount } from "../dom.js";
import { icon } from "../icons.js";
import { RESETS, formatCountdown, nextReset, tokyoNow } from "../japanClock.js";
import { newsCarousel, newsPlaceholder } from "../news.js";
import { go, state } from "../state.js";
import { scrollbox, userChip } from "../ui.js";

/** Cuadro con la hora de Tokio y las cuentas atras de los reinicios (se actualiza cada segundo). */
function japanBox() {
  const clock = h("strong", { class: "jtime" });
  const date = h("small", {});
  const rows = RESETS.map((reset) => ({ reset, left: h("b", {}) }));
  const el = h("section", { class: "japan", "aria-label": "Japan time" },
    h("div", { class: "jhead" }, h("span", { class: "jtitle" }, "JAPAN · TOKYO"), date, clock),
    h("div", { class: "jrows" }, rows.map(({ reset, left }) => h("div", { class: "jrow" },
      h("span", {}, `${reset.label}:`), left, h("small", {}, reset.at)))));
  const tick = () => {
    const now = Date.now(), jst = tokyoNow(now);
    clock.textContent = `${jst.time} JST`;
    date.textContent = jst.date;
    for (const { reset, left } of rows) left.textContent = formatCountdown(nextReset(now, reset.hour, reset.weekday) - now);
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
      tile("profile", "assignment_ind", "PROFILE", "profile")), "fill"),
    h("footer", {}, `v${__APP_VERSION__}`, userChip(state.user))));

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
