// Iconos en SVG incrustado (sin depender de Google Fonts, que Discord bloquea dentro de la Activity).
// Estilo "outlined" de Material Symbols: cuadricula de 24, trazo de 2. Para usar el glifo oficial de alguno,
// sustituye su entrada: ``body`` es el contenido del <svg> y hereda el color del texto (currentColor).
const S = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const F = 'fill="currentColor"';

/** Puntos de una estrella de 5 puntas (radio exterior R, interior r). */
const starPoints = (cx, cy, R, r) => Array.from({ length: 10 }, (_, i) => {
  const angle = -Math.PI / 2 + (i * Math.PI) / 5, radius = i % 2 ? r : R;
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)].map((n) => n.toFixed(2)).join(" ");
});

const ICONS = {
  apps: `<g ${F}><rect x="4" y="4" width="4" height="4"/><rect x="10" y="4" width="4" height="4"/><rect x="16" y="4" width="4" height="4"/>
    <rect x="4" y="10" width="4" height="4"/><rect x="10" y="10" width="4" height="4"/><rect x="16" y="10" width="4" height="4"/>
    <rect x="4" y="16" width="4" height="4"/><rect x="10" y="16" width="4" height="4"/><rect x="16" y="16" width="4" height="4"/></g>`,
  notes: `<path ${S} d="M4 6h16M4 12h16M4 18h10"/>`,
  share: `<g ${S}><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/>
    <path d="M8.3 10.7l7.4-4.4M8.3 13.3l7.4 4.4"/></g>`,
  qr_code_scanner: `<g ${S}><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/></g>
    <g ${F}><rect x="7" y="7" width="3.5" height="3.5"/><rect x="13.5" y="7" width="3.5" height="3.5"/><rect x="7" y="13.5" width="3.5" height="3.5"/><rect x="13.5" y="13.5" width="3.5" height="3.5"/></g>`,
  terminal_add: `<g ${S}><path d="M13 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6"/><path d="M7 10l3 3-3 3M12.5 16.5H16"/><path d="M18 2.5v7M14.5 6h7"/></g>`,
  document_share: `<g ${S}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M12 17v-5.5M9.5 13.5L12 11l2.5 2.5"/></g>`,
  strategy: `<g ${S}><path d="M4 4l5 5M9 4L4 9"/><circle cx="17.5" cy="18.5" r="2.7"/><path d="M12 6.5h2.5a3 3 0 0 1 3 3v3.3M15.5 10.8l2 2 2-2"/><path d="M4 18.5h5.5"/></g>`,
  assignment_ind: `<g ${S}><path d="M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3"/><rect x="9" y="2" width="6" height="4" rx="1"/>
    <circle cx="12" cy="11" r="2.3"/><path d="M7.8 18c.6-2.1 2.4-3.2 4.2-3.2s3.6 1.1 4.2 3.2"/></g>`,
  tactic: `<g ${S}><circle cx="5.5" cy="18.5" r="2.5"/><path d="M8 18.5h4a5 5 0 0 0 5-5V9.5"/><path d="M14.7 2.7l4.6 4.6M19.3 2.7l-4.6 4.6"/></g>`,
  dashboard_customize: `<g ${S}><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><path d="M17 13.5v7M13.5 17h7"/></g>`,
  search: `<g ${S}><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></g>`,
  manage_history: `<g ${S}><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/><path d="M12 8v4.2l2.8 1.8"/></g>`,
  star: `<polygon ${S} points="${starPoints(12, 12.6, 9.4, 4).join(" ")}"/>`,
  stars: `<path ${F} fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20z M${starPoints(12, 12.7, 6.4, 2.7).join(" L")}z"/>`,
  person_search: `<g ${S}><circle cx="9" cy="7.5" r="3.3"/><path d="M3 19c0-3.2 2.7-5.4 6-5.4"/><circle cx="16" cy="15.5" r="3.6"/><path d="M18.7 18.2l2.8 2.8"/></g>`,
  check_circle: `<g ${S}><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></g>`,
  lock_open: `<g ${S}><rect x="4.5" y="11" width="15" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 7.6-1.7"/></g>`,
  calendar_month: `<g ${S}><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></g><g ${F}><rect x="7" y="13" width="2.4" height="2.4"/><rect x="10.8" y="13" width="2.4" height="2.4"/><rect x="14.6" y="13" width="2.4" height="2.4"/><rect x="7" y="16.6" width="2.4" height="2.4"/><rect x="10.8" y="16.6" width="2.4" height="2.4"/></g>`,
  close: `<path ${S} d="M6 6l12 12M18 6L6 18"/>`,
  delete_forever: `<g ${S}><path d="M5 6.5h14M9.5 6.5V4.5h5v2M6.5 6.5l.9 13h9.2l.9-13"/><path d="M10 10.5l4 5M14 10.5l-4 5"/></g>`,
  broken_image: `<g ${S}><path d="M4 4h16v16H4z"/><path d="M4 15l4-4 3 3M14 20l4-5 2 2"/></g><g ${F}><circle cx="15.5" cy="8.5" r="1.6"/></g>`,
  event_busy: `<g ${S}><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M9.5 12.5l5 5M14.5 12.5l-5 5"/></g>`,
  breaking_news_alt_1: `<g ${S}><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 8v5"/></g><circle cx="12" cy="16.3" r="1.1" ${F}/>`,
};

/** Elemento <span class="ico"> con el icono dentro; el tamaño lo da el CSS (1em por defecto). */
export function icon(name) {
  const span = document.createElement("span");
  span.className = "ico";
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg viewBox="0 0 24 24" focusable="false">${ICONS[name] || ""}</svg>`;
  return span;
}
