// Foto de perfil con respaldo: prueba cada fuente de ``avatarSources`` en orden (API de terceros -> Discord -> por defecto)
// y, si ninguna carga, muestra la inicial del nombre.
import { h } from "./dom.js";
import { avatarSources } from "../core/user.js";

/** ``opts``: { hash, cls, name, withDefault }. Devuelve un <img> (o la inicial si no hay ninguna fuente). */
export function avatarImg(id, { hash = null, cls = "avatar", name = "?", withDefault = false } = {}) {
  const initial = () => h("div", { class: `${cls} initial` }, String(name).replace(/^@/, "").charAt(0).toUpperCase() || "?");
  const sources = avatarSources(id, hash, { withDefault });
  if (!sources.length) return initial();
  let next = 1;
  const img = h("img", { class: cls, src: sources[0], alt: "", referrerpolicy: "no-referrer" });
  img.addEventListener("error", () => {
    if (next < sources.length) img.src = sources[next++];
    else img.replaceWith(initial());
  });
  return img;
}
