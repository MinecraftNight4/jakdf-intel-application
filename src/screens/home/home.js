import { openCredits } from "./credits.js";
import { h, mount } from "../../ui/dom.js";
import { icon } from "../../ui/icons.js";
import { newsPlaceholder } from "./news.js";
import { mountNewsDesk } from "./news-desk.js";
import { go, state } from "../../core/state.js";
import { scrollbox, userChip } from "../../ui/ui.js";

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

  mountNewsDesk(newsSlot).catch((err) => {
    console.warn("Noticias no disponibles:", err);
    if (newsSlot.isConnected) newsSlot.replaceChildren(newsPlaceholder("News aren't available"));
  });
}
