// Ventana minimizada (PiP) o en cuadricula: Discord la deja muy pequeña, asi que en vez de la interfaz apretada
// se muestra solo el titulo de la app. Al volver a enfocarla reaparece todo tal cual estaba.
import { h } from "./dom.js";
import { watchLayoutMode } from "./discord.js";

const UNHANDLED = -1, FOCUSED = 0, PIP = 1, GRID = 2;     // ActivityLayoutMode de Discord

export function isCompactMode(mode) {
  return mode === PIP || mode === GRID;
}

export function watchCompactMode() {
  const cover = h("div", { class: "compact", "aria-hidden": "true", hidden: true },
    h("h1", { class: "brand" }, h("span", {}, "JAKDF"), h("small", {}, "INTEL")));
  document.body.append(cover);
  const apply = (mode) => {
    const compact = isCompactMode(mode);
    cover.hidden = !compact;
    document.documentElement.dataset.layout = compact ? "compact" : "focused";
  };
  watchLayoutMode(apply);
  return apply;                                            // tambien util para pruebas
}

export { UNHANDLED, FOCUSED, PIP, GRID };
