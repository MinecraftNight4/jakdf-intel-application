// Ventana minimizada (PiP) o en cuadricula: Discord la deja muy pequeña, asi que en vez de la interfaz apretada
// se muestra solo el titulo de la app. Al volver a enfocarla reaparece todo tal cual estaba.
import { h } from "./dom.js";
import { watchLayoutMode } from "../core/discord.js";

const UNHANDLED = -1, FOCUSED = 0, PIP = 1, GRID = 2;     // ActivityLayoutMode de Discord

export function isCompactMode(mode) {
  return mode === PIP || mode === GRID;
}

/** Ventana diminuta (la minimizada de Discord mide ~350x200): se detecta tambien por tamaño, por si el evento no llega. */
const TINY = "(max-width: 480px) and (max-height: 240px)";

export function watchCompactMode() {
  const cover = h("div", { class: "compact", "aria-hidden": "true", hidden: true },
    h("h1", { class: "brand" }, h("span", {}, "JAKDF"), h("small", {}, "INTEL")));
  document.body.append(cover);
  const tiny = window.matchMedia(TINY);
  let mode = FOCUSED;
  const refresh = () => {
    const compact = isCompactMode(mode) || tiny.matches;
    cover.hidden = !compact;
    document.documentElement.dataset.layout = compact ? "compact" : "focused";
  };
  tiny.addEventListener("change", refresh);
  refresh();
  watchLayoutMode((next) => { mode = next; refresh(); });
  return (next) => { mode = next; refresh(); };            // tambien util para pruebas
}

export { UNHANDLED, FOCUSED, PIP, GRID };
