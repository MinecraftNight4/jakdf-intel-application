// Controles propios (no los del sistema operativo): dropdown y dialogo de filtros con botones tipo STYLE (.abtn).
import { h } from "../../ui/dom.js";
import { dialog } from "../../ui/ui.js";

let openMenu = null;
const closeMenu = () => {
  if (!openMenu) return;
  openMenu.remove(); openMenu = null;
  document.removeEventListener("pointerdown", onOutside, true); window.removeEventListener("resize", closeMenu); window.removeEventListener("scroll", onScroll, true);
};
const onScroll = (event) => { if (openMenu && !openMenu.contains(event.target)) closeMenu(); };
const onOutside = (event) => { if (openMenu && !openMenu.contains(event.target) && !event.target.closest?.(".dd-btn")) closeMenu(); };

/**
 * Dropdown con el estilo de la app. ``options`` = [{ value, label, group? }] (``group`` agrupa con una cabecera).
 * ``onChange(value)`` recibe el valor elegido (texto). La lista se abre sobre todo lo demas (position: fixed) y se cierra al pulsar fuera.
 */
export function dropdown({ options, value = "", onChange, label = "", placeholder = "-", disabled = false, cls = "" }) {
  const current = options.find((o) => String(o.value) === String(value));
  const text = h("span", { class: "dd-text" }, current ? current.label : placeholder);
  const btn = h("button", { type: "button", class: `dd-btn${cls ? ` ${cls}` : ""}${current ? "" : " empty"}`, "aria-haspopup": "listbox", "aria-label": label || null, disabled: disabled ? "" : null },
    text, h("span", { class: "dd-arrow", "aria-hidden": "true" }, "▾"));
  btn.addEventListener("click", () => {
    if (openMenu) { const same = openMenu.__owner === btn; closeMenu(); if (same) return; }
    const items = [];
    let group = null;
    for (const o of options) {
      if (o.group && o.group !== group) { group = o.group; items.push(h("div", { class: "dd-group" }, o.group)); }
      items.push(h("button", { type: "button", class: `dd-opt${String(o.value) === String(value) ? " on" : ""}`, role: "option", onClick: () => { closeMenu(); onChange(String(o.value)); } }, o.label));
    }
    const menu = h("div", { class: "dd-menu", role: "listbox" }, items);
    menu.__owner = btn;
    document.body.append(menu);
    const r = btn.getBoundingClientRect();
    const room = Math.max(120, Math.min(280, window.innerHeight * 0.45));
    const below = window.innerHeight - r.bottom - 8, above = r.top - 8;
    const up = below < Math.min(room, menu.scrollHeight) && above > below;
    menu.style.width = `${r.width}px`;
    menu.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - r.width - 4))}px`;
    menu.style.maxHeight = `${Math.min(room, up ? above : below)}px`;
    menu.style.top = up ? "" : `${r.bottom + 2}px`;
    menu.style.bottom = up ? `${window.innerHeight - r.top + 2}px` : "";
    menu.querySelector(".dd-opt.on")?.scrollIntoView({ block: "nearest" });
    openMenu = menu;
    document.addEventListener("pointerdown", onOutside, true);
    window.addEventListener("resize", closeMenu);
    window.addEventListener("scroll", onScroll, true);
  });
  return btn;
}

/**
 * Filtros: ``groups`` = [{ key, label, options: [[valor, texto]], selected: Set }]. Cada opcion es un boton tipo STYLE que se enciende/apaga.
 * Con un grupo vacio no se filtra por el; con varias opciones encendidas basta con cumplir una. ``onChange()`` se llama en cada pulsacion.
 */
export function openFilterDialog(groups, onChange, title = "FILTERS") {
  const body = groups.map((g) => h("div", { class: "fgroup" }, h("b", { class: "flabel" }, g.label),
    h("div", { class: "fopts" }, g.options.map(([value, text]) => {
      const b = h("button", { type: "button", class: `abtn fbtn${g.selected.has(value) ? " on" : ""}`, "aria-pressed": String(g.selected.has(value)) }, text);
      b.addEventListener("click", () => {
        if (g.selected.has(value)) g.selected.delete(value); else g.selected.add(value);
        b.classList.toggle("on", g.selected.has(value)); b.setAttribute("aria-pressed", String(g.selected.has(value)));
        onChange();
      });
      return b;
    }))));
  return dialog(title, body, (close) => [
    h("button", { class: "btn", onClick: () => { for (const g of groups) g.selected.clear(); onChange(); close(); openFilterDialog(groups, onChange, title); } }, "Clear"),
    h("button", { class: "btn", onClick: close }, "Close")], { cls: "left filters" });
}

/** ¿``item`` cumple los filtros? ``valuesOf(item, key)`` -> lista de valores del item para ese grupo. */
export const passes = (groups, item, valuesOf) => groups.every((g) => !g.selected.size || valuesOf(item, g.key).some((v) => g.selected.has(v)));
export const countActive = (groups) => groups.reduce((n, g) => n + g.selected.size, 0);
