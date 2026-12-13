// EXPERIMENTO: scroll tactil manual solo para la lista de articulos.
// Si el gesto sigue cancelandose con esto activo, la causa esta fuera de la pagina (Discord / Android).
// Borrar este archivo y su import en main.js cuando termine la prueba.
const SELECTOR = ".desk-articles .sb-view";
const style = document.createElement("style");
style.textContent = `${SELECTOR}{touch-action:none!important}`;
document.head.append(style);

let drag = null;
let raf = 0;

function inertia(view, velocity) {
  let last = performance.now();
  const step = (now) => {
    const dt = now - last;
    last = now;
    view.scrollTop += velocity * dt;
    velocity *= Math.pow(0.995, dt);
    if (Math.abs(velocity) > 0.02) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
}

document.addEventListener("pointerdown", (e) => {
  if (e.pointerType !== "touch") return;
  const view = e.target.closest?.(SELECTOR);
  if (!view) return;
  cancelAnimationFrame(raf);
  drag = { view, id: e.pointerId, startY: e.clientY, lastY: e.clientY, lastT: e.timeStamp, velocity: 0, moved: false };
}, true);

document.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved) {
    if (Math.abs(e.clientY - drag.startY) < 6) return;
    drag.moved = true;
    try { drag.view.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
  }
  const dy = e.clientY - drag.lastY;
  drag.view.scrollTop -= dy;
  const dt = Math.max(1, e.timeStamp - drag.lastT);
  drag.velocity = 0.8 * drag.velocity + 0.2 * (-dy / dt);
  drag.lastY = e.clientY;
  drag.lastT = e.timeStamp;
}, true);

const finish = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const { view, velocity, moved } = drag;
  drag = null;
  if (!moved) return;
  const stop = (event) => { event.stopPropagation(); event.preventDefault(); };   // un arrastre no cuenta como toque
  document.addEventListener("click", stop, { capture: true, once: true });
  setTimeout(() => document.removeEventListener("click", stop, { capture: true }), 80);
  inertia(view, velocity);
};
document.addEventListener("pointerup", finish, true);
document.addEventListener("pointercancel", finish, true);
