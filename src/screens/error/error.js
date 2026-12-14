// Pantalla especial para mostrar errores: titulo de la app, burla en rojo, el error y un boton [CLOSE].
import { h, mount } from "../../ui/dom.js";
import { routes, state } from "../../core/state.js";

const TAUNT = "There is a Kaiju at\nthe end of the road!!";

export function errorText(err) {
  if (err == null) return "Unknown error";
  if (typeof err === "string") return err;
  if (err.message) return String(err.message);
  if (err.error) return String(err.error);
  try { return JSON.stringify(err); } catch { return String(err); }
}

/** Intenta volver al inicio; si no hay sesion o algo falla, recarga la Activity (vuelve a la pestaña inicial). */
export function closeError() {
  try {
    if (state.user && state.roster && state.roster.length && routes.home) { routes.home(); return; }
  } catch (err) {
    console.error(err);
  }
  location.reload();
}

/** ``context``: que se estaba haciendo ("Couldn't load your profile"); se muestra encima del detalle del error. */
export function errorScreen(app, err, context = "") {
  console.error(context, err);
  const text = context ? `${context}\n\n${errorText(err)}` : errorText(err);
  mount(app, h("div", { class: "screen errscreen" },
    h("h1", { class: "brand" }, h("span", {}, "JAKDF"), h("small", {}, "INTEL")),
    h("p", { class: "errtaunt" }, TAUNT),
    h("pre", { class: "errbox", role: "alert" }, text),
    h("button", { class: "btn back errclose", onClick: closeError }, "[CLOSE]")));
}
