// Piezas de interfaz reutilizables: barra de scroll siempre visible, texto que se desplaza,
// tooltips (ratón y tacto), dialogos, avisos y copiar al portapapeles.
import { h } from "./dom.js";
import { icon } from "./icons.js";
import { assetSources, withFallback } from "../core/remote.js";
import { displayName } from "../core/user.js";
import { avatarImg } from "./avatar.js";

// ---------------- icono de personaje ----------------
export function unitIcon(char) {
  const fallback = h("span", { class: "fallback" }, char.name.slice(0, 2));
  const img = h("img", { alt: "", loading: "lazy", draggable: "false" });    // loading va antes que src
  return withFallback(img, assetSources("characters", char.uuid), () => img.replaceWith(fallback));
}

// ---------------- scroll con barra siempre visible ----------------
// En el movil la barra nativa desaparece sola; esta se queda y muestra de un vistazo lo larga que es la lista.
export function scrollbox(content, cls = "") {
  const view = h("div", { class: "sb-view" }, content);
  const thumb = h("div", { class: "sb-thumb" });
  const track = h("div", { class: "sb-track" }, thumb);
  const box = h("div", { class: `sb ${cls}`.trim() }, view, track);

  const update = () => {
    const { scrollHeight, clientHeight, scrollTop } = view;
    const room = track.clientHeight;
    const overflow = scrollHeight - clientHeight;
    track.classList.toggle("off", overflow <= 1);
    if (overflow <= 1 || !room) return;
    const size = Math.max(36, (room * clientHeight) / scrollHeight);
    thumb.style.height = `${size}px`;
    thumb.style.transform = `translateY(${(room - size) * (scrollTop / overflow)}px)`;
  };
  view.addEventListener("scroll", update, { passive: true });
  const resize = new ResizeObserver(update);
  resize.observe(view);
  resize.observe(content);
  new MutationObserver(update).observe(content, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });

  thumb.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    thumb.setPointerCapture(event.pointerId);
    const startY = event.clientY;
    const startTop = view.scrollTop;
    const move = (ev) => {
      const room = track.clientHeight - thumb.offsetHeight;
      if (room > 0) view.scrollTop = startTop + ((ev.clientY - startY) * (view.scrollHeight - view.clientHeight)) / room;
    };
    const stop = () => {
      thumb.removeEventListener("pointermove", move);
      thumb.removeEventListener("pointerup", stop);
      thumb.removeEventListener("pointercancel", stop);
    };
    thumb.addEventListener("pointermove", move);
    thumb.addEventListener("pointerup", stop);
    thumb.addEventListener("pointercancel", stop);
  });
  track.addEventListener("pointerdown", (event) => {
    if (event.target !== track) return;
    const rect = thumb.getBoundingClientRect();
    view.scrollBy({ top: (event.clientY < rect.top ? -1 : 1) * view.clientHeight * 0.9, behavior: "smooth" });
  });

  requestAnimationFrame(update);
  return Object.assign(box, { view, update });
}

// ---------------- texto que se desplaza si no cabe ----------------
export function marquee(...children) {
  return h("div", { class: "mq" }, h("span", { class: "mq-in" }, ...children));
}

/** Mide los textos largos y activa la animacion solo en los que no caben. Llamar tras insertarlos en la pagina. */
function fitBox(box) {
  const inner = box.firstElementChild;
  if (!inner) return;
  const over = inner.scrollWidth - box.clientWidth;
  if (box.clientWidth > 0 && over > 2) {
    box.style.setProperty("--mq-shift", `-${over + 6}px`);
    box.style.setProperty("--mq-time", `${Math.max(4, (over + 6) / 28)}s`);
    box.classList.add("run");
  } else {
    box.classList.remove("run");
  }
}

// Se vuelve a medir sola cuando el cuadro cambia de tamaño (p. ej. una pestaña oculta que se muestra, o una ventana que se redimensiona).
const marqueeWatcher = typeof ResizeObserver === "function" ? new ResizeObserver((entries) => { for (const e of entries) fitBox(e.target.closest(".mq") || e.target); }) : null;

export function fitMarquees(root = document) {
  requestAnimationFrame(() => {
    for (const box of root.querySelectorAll(".mq")) {
      fitBox(box);
      if (marqueeWatcher) { marqueeWatcher.observe(box); if (box.firstElementChild) marqueeWatcher.observe(box.firstElementChild); }
    }
  });
}
window.addEventListener("resize", () => fitMarquees());

// ---------------- tooltips (ratón: al pasar; tacto: al tocar) ----------------
let tip = null;
let tipTimer = 0;

function tipElement() {
  if (!tip) {
    tip = h("div", { class: "tip", hidden: true });
    document.body.append(tip);
    document.addEventListener("pointerdown", (event) => { if (!event.target.closest("[data-uuid]")) hideTip(); });
  }
  return tip;
}

export function hideTip() {
  if (tip) tip.hidden = true;
}

/** info = { title, sub?, stars?: { have, max }, line? } */
export function showTip(target, info) {
  const el = tipElement();
  el.replaceChildren(...[
    h("strong", { style: info.titleColor ? `color:${info.titleColor}` : null }, info.title),
    info.sub && h("small", { style: info.subColor ? `color:${info.subColor}` : null }, info.sub),
    info.stars && h("span", { class: "stars", title: `${info.stars.have} dupes`, "aria-label": `${info.stars.have} dupes` },
      ...Array.from({ length: info.stars.max }, (_, i) => {
        const star = icon(i < info.stars.have ? "stars" : "star");
        if (i < info.stars.have) star.classList.add("on");
        return star;
      })),
    info.line && h("span", {}, info.line),
    ...(info.lines || []).map((line) => h("span", {}, line))].filter(Boolean));   // replaceChildren(undefined) escribiria el texto "undefined"
  el.classList.toggle("left", info.align === "left");
  el.hidden = false;
  const rect = target.getBoundingClientRect();
  const box = el.getBoundingClientRect();
  const x = Math.min(Math.max(4, rect.left + rect.width / 2 - box.width / 2), window.innerWidth - box.width - 4);
  const above = rect.top - box.height - 6;
  el.style.left = `${x}px`;
  el.style.top = `${above >= 4 ? above : rect.bottom + 6}px`;
}

/** Muestra el tooltip de cualquier hijo con data-uuid. ``describe(uuid)`` devuelve la info o null.
 *  ``touch: false`` = solo con el raton (para cuadriculas donde tocar ya hace otra cosa). */
export function attachTooltips(root, describe, { touch = true } = {}) {
  let kind = "mouse";
  const infoFor = (el) => (el ? describe(Number(el.dataset.uuid)) : null);
  root.addEventListener("pointerdown", (event) => { kind = event.pointerType || "mouse"; });
  root.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse") return;
    const el = event.target.closest("[data-uuid]");
    const info = infoFor(el);
    if (info) showTip(el, info); else hideTip();
  });
  root.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse") hideTip(); });
  root.addEventListener("click", (event) => {
    if (kind === "mouse" || !touch) return;
    const el = event.target.closest("[data-uuid]");
    const info = infoFor(el);
    if (!info) return hideTip();
    showTip(el, info);
    clearTimeout(tipTimer);
    tipTimer = setTimeout(hideTip, 2600);
  });
  root.addEventListener("scroll", hideTip, true);
}

// ---------------- dialogo ----------------
/** ``actions(close)`` devuelve los botones. Devuelve la funcion para cerrarlo. */
export function dialog(title, body, actions, opts = {}) {
  const onKey = (event) => { if (event.key === "Escape") close(); };
  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
  };
  const overlay = h("div", { class: "overlay", onClick: (event) => { if (event.target === overlay) close(); } },
    h("div", { class: `dialog${opts.cls ? ` ${opts.cls}` : ""}`, role: "dialog", "aria-label": title },
      h("i", { class: "dc tl" }), h("i", { class: "dc tr" }), h("i", { class: "dc bl" }), h("i", { class: "dc br" }), h("i", { class: "dc ml" }), h("i", { class: "dc mr" }),
      h("div", { class: "dscroll" }, opts.head || null, h("h2", {}, title), ...body), h("div", { class: "actions" }, ...actions(close))));
  document.addEventListener("keydown", onKey);
  document.body.append(overlay);
  return close;
}

// ---------------- avisos ----------------
// Arriba en el centro, fondo negro (90% opaco) difuminado a los lados. Maximo 3 a la vez (si llega otro, se va el mas viejo),
// duran 8 s y se desvanecen rapido; tocar un aviso lo quita.
export const TOAST_MAX = 3, TOAST_MS = 8000, TOAST_FADE_MS = 250;
export function toast(text) {
  let box = document.querySelector(".toasts");
  if (!box) {
    box = h("div", { class: "toasts", "aria-live": "polite" });
    document.body.append(box);
  }
  const el = h("div", { class: "toast", role: "status" }, h("span", {}, String(text)));
  let timer = 0;
  const dismiss = () => {
    clearTimeout(timer);
    if (!el.isConnected || el.classList.contains("out")) return;
    el.classList.add("out");
    setTimeout(() => el.remove(), TOAST_FADE_MS);
  };
  el.addEventListener("click", () => { clearTimeout(timer); el.remove(); });      // tocar: fuera al instante
  box.append(el);
  while (box.querySelectorAll(".toast:not(.out)").length > TOAST_MAX) box.querySelector(".toast:not(.out)").remove();   // el mas viejo
  timer = setTimeout(dismiss, TOAST_MS);
  return dismiss;
}

// ---------------- portapapeles ----------------
// Dentro de la Activity el navegador puede bloquear el portapapeles: se intenta la via moderna y luego la antigua.
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { /* se prueba la via antigua */ }
  const area = h("textarea", { readonly: true, style: "position:fixed;left:-1000px;top:0;opacity:0" });
  area.value = text;
  document.body.append(area);
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  area.remove();
  return ok;
}

// ---------------- piezas comunes de pantalla ----------------
export function userChip(user) {
  return h("div", { class: "user" },
    avatarImg(user.id, { hash: user.avatar, cls: "avatar", name: displayName(user) }),
    h("span", {}, "@" + user.username));
}

/** Cabecera: boton de volver, titulo y (opcional) algo a la derecha. */
export function header(onBack, title, right = null) {
  return h("header", {}, onBack && h("button", { class: "btn back", onClick: onBack, title: "Back" }, "←"), h("h1", {}, title), right);
}

export const ZOOM_MIN = 1, ZOOM_MAX = 8;
export const clampZoom = (value) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));

/**
 * Imagen ampliada con zoom: rueda del raton, pellizco con dos dedos, doble toque/clic, botones + / - / 1:1 y arrastre para moverla.
 * Se cierra tocando fuera de la imagen, con la X roja o con Escape.
 */
export function zoomImage(src) {
  let scale = 1, tx = 0, ty = 0;
  const close = () => { box.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = (event) => {
    if (event.key === "Escape") { event.stopImmediatePropagation(); close(); }
    else if (event.key === "+" || event.key === "=") zoomAt(1.4, 0, 0);
    else if (event.key === "-") zoomAt(1 / 1.4, 0, 0);
    else if (event.key === "0") reset();
  };
  const img = h("img", { src, alt: "", draggable: "false" });
  const label = h("span", { class: "lbz" }, "100%");

  function apply() {
    const w = (img.offsetWidth * scale) / 2, hh = (img.offsetHeight * scale) / 2;      // la imagen no se puede sacar de la pantalla
    const maxX = Math.max(0, w + box.clientWidth / 2 - 80), maxY = Math.max(0, hh + box.clientHeight / 2 - 80);   // siempre queda un trozo visible
    tx = Math.min(maxX, Math.max(-maxX, tx)); ty = Math.min(maxY, Math.max(-maxY, ty));
    if (scale === 1) { tx = 0; ty = 0; }
    img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    img.classList.toggle("zoomed", scale > 1);
    label.textContent = `${Math.round(scale * 100)}%`;
  }
  /** Cambia el zoom por ``factor`` manteniendo fijo el punto (cx, cy) (relativo al centro de la pantalla). */
  function zoomAt(factor, cx, cy) {
    const next = clampZoom(scale * factor), ratio = next / scale;
    tx = cx - (cx - tx) * ratio; ty = cy - (cy - ty) * ratio; scale = next;
    apply();
  }
  const reset = () => { scale = 1; tx = 0; ty = 0; apply(); };
  const centre = (event) => { const r = box.getBoundingClientRect(); return [event.clientX - r.left - r.width / 2, event.clientY - r.top - r.height / 2]; };

  // ---- gestos ----
  const pointers = new Map();
  let pinch = 0, moved = false;
  img.addEventListener("pointerdown", (event) => {
    img.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    moved = false;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  img.addEventListener("pointermove", (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    if (pointers.size === 2) {
      pointers.set(event.pointerId, [event.clientX, event.clientY]);
      const [a, b] = [...pointers.values()], distance = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const r = box.getBoundingClientRect();
      if (pinch) zoomAt(distance / pinch, (a[0] + b[0]) / 2 - r.left - r.width / 2, (a[1] + b[1]) / 2 - r.top - r.height / 2);
      pinch = distance; moved = true;
    } else if (scale > 1) {
      tx += event.clientX - last[0]; ty += event.clientY - last[1];
      pointers.set(event.pointerId, [event.clientX, event.clientY]);
      moved = true; apply();
    }
  });
  const release = (event) => { pointers.delete(event.pointerId); pinch = 0; };
  img.addEventListener("pointerup", release); img.addEventListener("pointercancel", release);
  img.addEventListener("dblclick", (event) => { if (scale > 1) reset(); else zoomAt(2.5, ...centre(event)); });

  const button = (text, title, onClick) => h("button", { class: "lbtn", title, "aria-label": title, onClick: (event) => { event.stopPropagation(); onClick(); } }, text);
  const bar = h("div", { class: "lbbar", onClick: (event) => event.stopPropagation() },
    button("−", "Zoom out", () => zoomAt(1 / 1.4, 0, 0)), label, button("+", "Zoom in", () => zoomAt(1.4, 0, 0)), button("1:1", "Reset zoom", reset),
    h("button", { class: "lbtn lbx", title: "Close", "aria-label": "Close", onClick: (event) => { event.stopPropagation(); close(); } }, "✕"));
  const box = h("div", { class: "lightbox", onClick: (event) => { if (event.target !== img && !moved) close(); } },
    img, bar);
  box.addEventListener("pointerdown", (event) => { if (event.target === box) moved = false; });   // un gesto anterior no debe bloquear el cierre
  box.addEventListener("wheel", (event) => { event.preventDefault(); zoomAt(event.deltaY < 0 ? 1.2 : 1 / 1.2, ...centre(event)); }, { passive: false });
  document.addEventListener("keydown", onKey, true);
  document.body.append(box);
  return close;
}
