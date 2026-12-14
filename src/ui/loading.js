// Pantalla de carga: banner animado con un mensaje que cambia solo, y bloquea toda la interfaz mientras dura.
// Los mensajes salen de /loading-tips.json (editable sin tocar el codigo); si no se puede leer se usan los de abajo.
import { h } from "./dom.js";

const FALLBACK = ["Deploying units in affected areas...", "Scanning dimensional rifts...."];
let tips = FALLBACK;
let seconds = 10;
let pending = 0;
let overlay = null, tipEl = null, tipTimer = 0, showTimer = 0, hideTimer = 0, lastTip = -1;
const blocked = [];                                  // elementos a los que se les puso ``inert``

/** Lee los mensajes (una vez, sin bloquear nada). */
export async function loadTips() {
  try {
    const reply = await fetch("/loading-tips.json");
    const json = await reply.json();
    const list = (Array.isArray(json.tips) ? json.tips : []).map((t) => String(t).trim()).filter(Boolean);
    if (list.length) tips = list;
    if (Number(json.seconds) >= 2) seconds = Number(json.seconds);
  } catch { /* se quedan los de siempre */ }
}

function nextTip() {
  if (tips.length > 1) {                             // al azar, sin repetir el anterior
    let i;
    do { i = Math.floor(Math.random() * tips.length); } while (i === lastTip);
    lastTip = i;
  } else lastTip = 0;
  return tips[lastTip];
}

function build() {
  tipEl = h("p", { class: "ltip" });
  overlay = h("div", { class: "loading", role: "status", "aria-live": "polite", "aria-label": "Loading" },
    h("div", { class: "lbanner" }, h("img", { src: "/img/loading_banner.webp", alt: "", draggable: "false" }), tipEl));
  document.body.append(overlay);
}

let opened = false;                                  // la pantalla esta (o esta a punto de estar) visible

function open() {
  opened = true;
  clearTimeout(hideTimer);
  if (!overlay) build();
  overlay.hidden = false;
  tipEl.textContent = nextTip();
  clearInterval(tipTimer);
  tipTimer = setInterval(() => { tipEl.textContent = nextTip(); }, seconds * 1000);
  for (const child of document.body.children) {      // nada de lo de abajo se puede tocar ni enfocar
    if (child !== overlay && !child.inert && child.tagName !== "SCRIPT") { child.inert = true; blocked.push(child); }
  }
  requestAnimationFrame(() => { if (opened) overlay.classList.add("show"); });   // si se cerro antes del frame, no mostrarla
}

function close() {
  opened = false;
  clearInterval(tipTimer);
  overlay.classList.remove("show");
  while (blocked.length) blocked.pop().inert = false;
  hideTimer = setTimeout(() => { overlay.hidden = true; }, 220);
}

/** Muestra la pantalla de carga. Devuelve la funcion que la quita (varias a la vez: se queda hasta que acaben todas).
 *  ``delay``: ms de espera antes de mostrarla (evita un parpadeo si lo que se carga es instantaneo). */
export function startLoading({ delay = 140 } = {}) {
  let done = false;
  pending++;
  if (pending === 1) {
    clearTimeout(showTimer);
    if (delay > 0) showTimer = setTimeout(() => { if (pending > 0) open(); }, delay);
    else open();
  }
  return () => {
    if (done) return;
    done = true;
    pending = Math.max(0, pending - 1);
    if (pending === 0) {
      clearTimeout(showTimer);
      if (opened) close();
    }
  };
}

/** Atajo: ``await withLoading(promesa)``. */
export async function withLoading(promise, options) {
  const stop = startLoading(options);
  try { return await promise; } finally { stop(); }
}

/** Quita la pantalla de carga pase lo que pase (para mostrar un error). */
export function stopAllLoading() {
  pending = 0;
  clearTimeout(showTimer);
  if (opened) close();
}
