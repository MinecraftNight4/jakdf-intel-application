// Ventana de busqueda de jugadores (por @username o ID). ``onPick({ userId, username })`` se llama al elegir uno.
// No busca nada mientras escribes: solo al pulsar el boton de buscar (o Enter, que es lo mismo).
import { searchProfiles } from "../core/api.js";
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { dialog } from "./ui.js";

const MIN_CHARS = 3;                                  // menos letras = demasiados resultados y mas lecturas a la base
const HINT = `Type a @username or Discord ID (at least ${MIN_CHARS} characters) and press the search button.`;

export function openAccountSearch(onPick) {
  const results = h("div", { class: "results" }, h("p", { class: "hint" }, HINT));
  let seq = 0;
  const input = h("input", { type: "search", placeholder: "@username or Discord ID", autocomplete: "off", spellcheck: "false",
    onKeydown: (event) => { if (event.key === "Enter") { event.preventDefault(); run(); } } });
  const button = h("button", { class: "btn sbtn", type: "button", "aria-label": "Search", title: "Search", onClick: () => run() }, icon("person_search"));
  const bar = h("div", { class: "sbar" }, input, button);

  const close = dialog("Search profiles", [bar, results], (closeIt) => [h("button", { class: "btn", onClick: closeIt }, "Close")]);

  function show(found) {
    results.replaceChildren(...(found.length
      ? found.map((p) => h("button", { class: "res", onClick: () => { close(); onPick(p); } },
          h("span", { class: "at" }, `@${p.username}`), h("span", { class: "id" }, p.userId)))
      : [h("p", { class: "hint" }, "No players found. They need to have saved a profile.")]));
  }

  async function run() {
    const q = input.value.trim().replace(/^@/, "");
    if (q.length < MIN_CHARS) { seq++; results.replaceChildren(h("p", { class: "hint" }, HINT)); return; }
    const mine = ++seq;
    button.disabled = true;
    results.replaceChildren(h("p", { class: "hint" }, "Searching…"));
    try {
      const found = await searchProfiles(q);
      if (mine === seq) show(found);
    } catch (err) {
      if (mine === seq) results.replaceChildren(h("p", { class: "error" }, err.message));
    } finally {
      if (mine === seq) button.disabled = false;
    }
  }
  setTimeout(() => input.focus({ preventScroll: true }), 50);
  return close;
}
