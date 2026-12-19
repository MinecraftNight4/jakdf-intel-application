// Ventana de creditos y cambios (textos de app_credit.txt y app_changelog.txt del repositorio de respaldo).
import { h } from "../../ui/dom.js";
import { sdk } from "../../core/discord.js";
import { bustImages, fetchChangelog, fetchCredit, resetDataCache } from "../../core/remote.js";
import { idbClear } from "../../core/idb.js";
import { getRoster } from "../../core/api.js";
import { startLoading } from "../../ui/loading.js";
import { errorScreen } from "../error/error.js";
import { go, loadPrefixColors, sortRoster, state } from "../../core/state.js";
import { dialog, toast } from "../../ui/ui.js";

/** Markdown muy simple -> nodos: "# titulo", "- item", [texto](url) y lineas normales. */
export function renderText(text) {
  const out = [];
  const inline = (line) => {
    const nodes = []; let last = 0;
    for (const m of line.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g)) {
      if (m.index > last) nodes.push(line.slice(last, m.index));
      nodes.push(h("a", { href: m[2], class: "xlink", onClick: (e) => { e.preventDefault(); try { sdk.commands.openExternalLink({ url: m[2] }); } catch { window.open(m[2], "_blank"); } } }, m[1]));
      last = m.index + m[0].length;
    }
    if (last < line.length) nodes.push(line.slice(last));
    return nodes;
  };
  for (const raw of String(text).replace(/\r/g, "").split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) { out.push(h("div", { class: "gap" })); continue; }
    const head = /^(#{1,6})\s+(.*)$/.exec(line);
    if (head) out.push(h("h3", {}, ...inline(head[2])));
    else if (/^\s*[-*]\s+/.test(line)) out.push(h("p", { class: "li" }, "• ", ...inline(line.replace(/^\s*[-*]\s+/, ""))));
    else out.push(h("p", {}, ...inline(line)));
  }
  return out;
}

/** Caja de texto que se desplaza arrastrando (raton o dedo) ademas de con la rueda. */
export function dragScrollBox(children, cls = "") {
  const box = h("div", { class: `dragbox ${cls}`.trim() }, ...children);
  let press = null;
  box.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.target.closest("a")) return;       // el dedo ya desplaza de forma nativa; los enlaces siguen siendo clic
    press = { y: e.clientY, top: box.scrollTop };
    box.setPointerCapture(e.pointerId); box.classList.add("grab");
  });
  box.addEventListener("pointermove", (e) => { if (press) box.scrollTop = press.top - (e.clientY - press.y); });
  const stop = () => { press = null; box.classList.remove("grab"); };
  box.addEventListener("pointerup", stop); box.addEventListener("pointercancel", stop);
  return box;
}

/** Vacia lo guardado en el navegador y vuelve a pedir los datos SIN recargar la pagina (recargar el iframe de Discord deja la Activity cargando para siempre). */
export async function clearCache() {
  const stop = startLoading({ delay: 0 });
  try {
    try { localStorage.clear(); } catch { /* sin acceso */ }
    try { sessionStorage.clear(); } catch { /* sin acceso */ }
    try { for (const key of await caches.keys()) await caches.delete(key); } catch { /* sin Cache Storage */ }
    await idbClear();
    resetDataCache();
    state.ownedBy.clear(); state.profiles.clear(); state.names.clear(); state.meta.clear();
    bustImages();
    state.roster = sortRoster(await getRoster());
    state.byUuid = new Map(state.roster.map((c) => [c.uuid, c]));
    await loadPrefixColors();
    stop();
    go("home");
    toast("Cache cleared");
  } catch (err) {
    stop();
    errorScreen(document.getElementById("app"), err, "Couldn't refresh the data.");
  }
}

export function openCredits() {
  const credit = h("div", { class: "credit" }, h("p", { class: "hint" }, "Loading…"));
  const log = dragScrollBox([h("p", { class: "hint" }, "Loading…")], "changelog");
  const fill = (el, loader, make) => loader().then((t) => el.replaceChildren(...make(t)))
    .catch(() => el.replaceChildren(h("p", { class: "hint" }, "Not available right now.")));
  fill(credit, fetchCredit, renderText);
  const logFill = (nodes) => { log.replaceChildren(...nodes); };
  fetchChangelog().then((t) => logFill(renderText(t))).catch(() => logFill([h("p", { class: "hint" }, "Not available right now.")]));
  dialog("CREDITS", [credit, h("h3", { class: "chead" }, "CHANGELOG"), log], (close) => [
    h("button", { class: "btn", onClick: () => { close(); clearCache(); } }, "Clear cache"),
    h("button", { class: "btn", onClick: close }, "Close")]);
}
