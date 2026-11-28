// Ventana de busqueda de jugadores (por @username o ID). ``onPick({ userId, username })`` se llama al elegir uno.
import { searchProfiles } from "./api.js";
import { h } from "./dom.js";
import { dialog } from "./ui.js";

const MIN_CHARS = 3;                                  // menos letras = demasiados resultados y mas lecturas a la base
const DELAY_MS = 600;                                 // espera a que dejes de escribir

export function openAccountSearch(onPick) {
  const results = h("div", { class: "results" }, h("p", { class: "hint" }, `Type at least ${MIN_CHARS} characters.`));
  let timer = 0, seq = 0;
  const input = h("input", { type: "search", placeholder: "@username or Discord ID", autocomplete: "off", spellcheck: "false", onInput: () => schedule() });

  const close = dialog("Search profiles", [input, results], (closeIt) => [h("button", { class: "btn", onClick: closeIt }, "Close")]);

  function show(found) {
    results.replaceChildren(...(found.length
      ? found.map((p) => h("button", { class: "res", onClick: () => { close(); onPick(p); } },
          h("span", { class: "at" }, `@${p.username}`), h("span", { class: "id" }, p.userId)))
      : [h("p", { class: "hint" }, "No players found. They need to have saved a profile.")]));
  }

  function schedule() {
    clearTimeout(timer);
    const q = input.value.trim().replace(/^@/, "");
    if (q.length < MIN_CHARS) { seq++; results.replaceChildren(h("p", { class: "hint" }, `Type at least ${MIN_CHARS} characters.`)); return; }
    results.replaceChildren(h("p", { class: "hint" }, "Searching…"));
    timer = setTimeout(async () => {
      const mine = ++seq;
      try {
        const found = await searchProfiles(q);
        if (mine === seq) show(found);
      } catch (err) {
        if (mine === seq) results.replaceChildren(h("p", { class: "error" }, err.message));
      }
    }, DELAY_MS);
  }
  setTimeout(() => input.focus({ preventScroll: true }), 50);
  return close;
}
