// Preferencias de esta pantalla (pestañas, filtros). No son datos del perfil y no van a Turso.
const PREFIX = "jakdf.pref.";

export function prefGet(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw == null) return fallback;
    const value = JSON.parse(raw);
    return value === undefined ? fallback : value;
  } catch { return fallback; }
}

export function prefSet(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* modo privado */ }
}

/** Restaura los Set de un grupo de filtros guardado como { clave: [valores] }. */
export function applyFilterSelection(groups, saved) {
  if (!saved || typeof saved !== "object") return groups;
  for (const group of groups) {
    const values = Array.isArray(saved[group.key]) ? saved[group.key] : [];
    for (const value of values) {
      const hit = group.options.find(([option]) => option === value || String(option) === String(value));
      if (hit) group.selected.add(hit[0]);
    }
  }
  return groups;
}

export function writeFilterSelection(key, groups) {
  const out = {};
  for (const group of groups) if (group.selected?.size) out[group.key] = [...group.selected];
  prefSet(key, out);
}
