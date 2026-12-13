// TEMPORAL: muestra en pantalla los eventos tactiles y la posicion del scroll de la lista de articulos.
// Borrar este archivo y su import en main.js cuando termine la prueba.
const log = document.createElement("pre");
log.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:9999;margin:0;max-height:24vh;overflow:hidden;font:10px monospace;background:#000c;color:#0f0;pointer-events:none";
document.body.append(log);
const lines = [];
let last = 0;
const say = (text) => { lines.push(text); if (lines.length > 14) lines.shift(); log.textContent = lines.join("\n"); };
const view = () => document.querySelector(".desk-articles .sb-view");
const where = () => { const v = view(); return v ? `${Math.round(v.scrollTop)}/${Math.round(v.scrollHeight - v.clientHeight)}` : "-"; };
for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "touchstart", "touchend", "touchcancel"]) {
  document.addEventListener(type, (e) => {
    if (type === "pointermove" && e.timeStamp - last < 150) return;
    last = e.timeStamp;
    const y = e.clientY ?? e.changedTouches?.[0]?.clientY ?? -1;
    say(`${type} y=${Math.round(y)} top=${where()}`);
  }, { capture: true, passive: true });
}
document.addEventListener("scroll", () => say(`SCROLL top=${where()}`), { capture: true, passive: true });
