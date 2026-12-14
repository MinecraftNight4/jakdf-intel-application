// Los textos de los botones llevan texto deslizante (marquee) cuando no caben: se envuelve cualquier texto suelto de un
// <button> en un .mq y se mide. Funciona solo, tambien con los botones que se crean o cambian despues.
import { fitMarquees } from "./ui.js";

const SKIP = ".dot, .nav, .card, .sb-thumb";

/** Envuelve el texto suelto de un boton. true si cambio algo. */
function wrapText(button) {
  if (button.matches(SKIP)) return false;
  let changed = false;
  for (const node of [...button.childNodes]) {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
    const inner = document.createElement("span");
    inner.className = "mq-in";
    inner.textContent = node.textContent.trim();
    const box = document.createElement("span");
    box.className = "mq";
    box.append(inner);
    node.replaceWith(box);
    changed = true;
  }
  return changed;
}

export function autoFitButtons(root = document.body) {
  const queue = new Set();
  let scheduled = false;
  const flush = () => {
    scheduled = false;
    let touched = false;
    for (const el of queue) {
      if (!el.isConnected) continue;
      const own = el.closest("button");
      if (own) touched = wrapText(own) || touched;
      if (el.querySelectorAll) for (const button of el.querySelectorAll("button")) touched = wrapText(button) || touched;
    }
    queue.clear();
    if (touched) fitMarquees(document);
  };
  const schedule = () => { if (!scheduled) { scheduled = true; requestAnimationFrame(flush); } };
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const node of m.addedNodes) queue.add(node.nodeType === Node.ELEMENT_NODE ? node : m.target);
    }
    schedule();
  }).observe(root, { childList: true, subtree: true });
  queue.add(root);
  schedule();
}
