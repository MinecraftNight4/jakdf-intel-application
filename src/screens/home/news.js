// Carrusel de noticias (16:9): tarjetas deslizables, titulo con texto deslizante y cuenta atras de la caducidad.
// Pasa solo a la siguiente: cuando el titulo largo termino de deslizarse (ida y vuelta) o, si cabe entero, a los 8 s.
import { sdk } from "../../core/discord.js";
import { h } from "../../ui/dom.js";
import { icon } from "../../ui/icons.js";
import { remote } from "../../core/remote.js";

const IDLE_MS = () => Number(window.__NEWS_IDLE_MS) || 8000;    // (la variable solo la usan las pruebas)

/** Dentro de Discord los enlaces se abren con el SDK (la Activity no puede navegar fuera). */
async function openLink(url) {
  try { await sdk.commands.openExternalLink({ url }); } catch { window.open(url, "_blank", "noopener"); }
}

const pad = (n) => String(n).padStart(2, "0");
/** "2d 5h" a partir de un dia; "HH:MM:SS" por debajo. */
export function countdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), mm = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${hh}h` : `${pad(hh)}:${pad(mm)}:${pad(s % 60)}`;
}

const alive = (item, now = Date.now() / 1000) => !item.expire || item.expire > now;

const noImage = () => h("div", { class: "noimg" }, icon("breaking_news_alt_1"));
/** Imagen de la tarjeta por URL (pasa por el proxy de Discord). Las URL firmadas caducan: si falla, se muestra el recuadro vacio. */
function newsImage(src) {
  const img = h("img", { src: remote(src), alt: "", draggable: "false" });
  img.addEventListener("error", () => img.replaceWith(noImage()), { once: true });
  return img;
}

/** Cuadro 16:9 vacio (cargando / sin noticias). */
export function newsPlaceholder(text) {
  return h("div", { class: "news empty" }, icon("breaking_news_alt_1"), h("span", {}, text));
}

/** ``items`` = noticias de /api/news. Devuelve el elemento, o null si no queda ninguna vigente.
 *  Dispara el evento "expired" en el elemento cuando alguna caduca mientras esta abierto. */
export function newsCarousel(items) {
  const list = items.filter((item) => alive(item));
  if (!list.length) return null;

  const cards = list.map((item) => {
    const timer = item.expire ? h("span", { class: "cd" }) : null;
    const inner = h("span", { class: "mq-in" }, item.text, timer);
    return h("button", { class: "card", onClick: () => openLink(item.url), title: item.text },
      item.image ? newsImage(item.image) : noImage(),
      h("span", { class: "cap" }, h("span", { class: "mq" }, inner)));
  });
  const track = h("div", { class: "track" }, cards);
  const many = list.length > 1;
  const dots = list.map((_, i) => h("button", { class: "dot", "aria-label": `News ${i + 1}`, onClick: () => show(i) }));
  const root = h("div", { class: "news" }, track,
    many && h("button", { class: "nav prev", "aria-label": "Previous", onClick: () => show(index() - 1) }, "‹"),
    many && h("button", { class: "nav next", "aria-label": "Next", onClick: () => show(index() + 1) }, "›"),
    many && h("div", { class: "dots" }, dots));

  const index = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  function show(i) {
    track.scrollTo({ left: ((i + list.length) % list.length) * track.clientWidth, behavior: "smooth" });
  }

  // cuenta atras de las que caducan (una vez por segundo)
  const tick = () => {
    const now = Date.now() / 1000;
    list.forEach((item, i) => {
      if (!item.expire) return;
      cards[i].querySelector(".cd").textContent = ` · ⌛ ${countdown(item.expire - now)}`;
    });
    if (list.some((item) => !alive(item, now))) root.dispatchEvent(new CustomEvent("expired"));
  };
  tick();

  // texto deslizante del titulo: solo se mueve el de la tarjeta visible
  function measure(card) {
    const box = card.querySelector(".mq"), inner = box.firstElementChild;
    const over = inner.scrollWidth - box.clientWidth;
    if (box.clientWidth > 0 && over > 2) {
      const time = Math.max(4, (over + 6) / 28);
      box.style.setProperty("--mq-shift", `-${over + 6}px`);
      box.style.setProperty("--mq-time", `${time}s`);
      return time;
    }
    return 0;
  }
  const stopSliders = () => cards.forEach((card) => card.querySelector(".mq").classList.remove("run"));

  let paused = false, waiter = 0, offIteration = null;
  function arm() {
    clearTimeout(waiter);
    offIteration?.();
    offIteration = null;
    stopSliders();
    if (!root.isConnected) return;
    const card = cards[index()] || cards[0];
    const time = measure(card);
    const box = card.querySelector(".mq");
    if (time) {                                                  // titulo largo: se desliza (ida y vuelta) y despues pasa
      void box.offsetWidth;                                      // reinicia la animacion desde el principio
      box.classList.add("run");
      if (!many || paused) return;
      let laps = 0;
      const inner = box.firstElementChild;
      const onLap = () => { if (++laps >= 2) { offIteration?.(); show(index() + 1); } };
      inner.addEventListener("animationiteration", onLap);
      offIteration = () => inner.removeEventListener("animationiteration", onLap);
      waiter = setTimeout(() => show(index() + 1), (time * 2 + 3) * 1000);   // por si la animacion no avanza (pestaña oculta)
    } else if (many && !paused) {
      waiter = setTimeout(() => show(index() + 1), IDLE_MS());
    }
  }

  let settle = 0, shown = -1;
  const onScroll = () => {
    dots.forEach((d, i) => d.classList.toggle("on", i === index()));
    clearTimeout(settle);
    settle = setTimeout(() => { if (index() !== shown) { shown = index(); arm(); } }, 160);
  };
  track.addEventListener("scroll", onScroll, { passive: true });
  root.addEventListener("pointerenter", () => { paused = true; clearTimeout(waiter); });
  root.addEventListener("pointerleave", () => { paused = false; arm(); });
  root.addEventListener("pointerdown", () => { clearTimeout(waiter); });

  const clock = setInterval(() => { if (!root.isConnected) { clearInterval(clock); clearTimeout(waiter); return; } tick(); }, 1000);
  requestAnimationFrame(() => requestAnimationFrame(() => { shown = index(); onScroll(); arm(); }));
  window.addEventListener("resize", () => { if (root.isConnected) arm(); });
  return root;
}
