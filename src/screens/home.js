import { getNews } from "../api.js";
import { openCredits } from "../credits.js";
import { h, mount } from "../dom.js";
import { icon } from "../icons.js";
import { newsCarousel, newsPlaceholder } from "../news.js";
import { go, state } from "../state.js";
import { scrollbox, userChip } from "../ui.js";

export function homeScreen(app) {
  const newsSlot = h("div", { class: "newsslot" }, newsPlaceholder("Loading news…"));
  const tile = (cls, ico, text, route) => h("button", { class: `tile ${cls}`, onClick: () => go(route) }, icon(ico), h("span", { class: "mq" }, h("span", { class: "mq-in" }, text)));
  mount(app, h("div", { class: "screen home" },
    h("h1", { class: "brand" }, h("span", {}, "JAKDF"), h("small", {}, "INTEL")),
    h("div", { class: "top" }, newsSlot),
    scrollbox(h("div", { class: "tools" },
      tile("squad", "strategy", "SQUAD BUILDER", "squad"),
      tile("profile", "assignment_ind", "PROFILE", "profile"),
      tile("calendar", "calendar_month", "CALENDAR", "calendar")), "fill"),
    h("footer", {}, h("button", { class: "abtn credit", title: "Credits and changelog", onClick: openCredits }, `v${__APP_VERSION__} · ${__APP_BUILD__}`), userChip(state.user))));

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
