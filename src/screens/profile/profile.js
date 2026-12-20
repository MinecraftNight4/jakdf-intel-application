import { emptyBuild, GROUPS, isEmptyBuild, MAX_DUPES, MAX_LEVEL, MAX_POTENTIAL, packGear, packSave, packUnits } from "../../../shared/profileCodec.js";
import { compute, pieceLabel, pieceValueText, SLOT_NAMES, SLOTS, statTypes, unipartsAllowed, valueOptions, weaponAllowed, weaponFits, weaponStats } from "../../../shared/stats.js";
import { deleteProfile, saveProfile } from "../../core/api.js";
import { h, mount } from "../../ui/dom.js";
import { openAccountSearch } from "../../ui/accountSearch.js";
import { countActive, dropdown, openFilterDialog, passes } from "./controls.js";
import { sdk } from "../../core/discord.js";
import { icon } from "../../ui/icons.js";
import { stopAllLoading, withLoading } from "../../ui/loading.js";
import { characterReport, equippedWeapon, hasPotential, statDiff } from "./profileModel.js";
import { RANK_COLORS } from "./rank.js";
import { unipartImageUrl, weaponImageUrl } from "../../core/remote.js";
import { errorScreen } from "../error/error.js";
import { charColor, charName, forgetOwnProfile, go, loadProfile, state } from "../../core/state.js";
import { applyFilterSelection, prefGet, prefSet } from "../../core/prefs.js";
import { attachTooltips, copyText, dialog, fitMarquees, header, marquee, scrollbox, toast, unitIcon, userChip } from "../../ui/ui.js";
import { avatarImg } from "../../ui/avatar.js";

const ACTIVITY_ID = "1412586378168111135";
const STAT_ROWS = [["Hp", "HP"], ["Attack", "ATK"], ["Defense", "DEF"], ["Speed", "SPD"], ["CriticalRate", "Crit Rate"], ["CriticalDamage", "Crit DMG"]];
const WEAPON_COLOR = "#ffd84a";

// ---------------------------------------------------------------- piezas comunes
/** "3 days ago", "just now"... a partir de segundos unix (0 = nunca). */
export function timeAgo(seconds, now = Date.now() / 1000) {
  if (!seconds) return "never";
  const s = Math.max(0, Math.floor(now - (seconds > 1e12 ? seconds / 1000 : seconds)));
  const unit = (n, name) => `${n} ${name}${n === 1 ? "" : "s"} ago`;
  if (s < 60) return "just now";
  if (s < 3600) return unit(Math.floor(s / 60), "minute");
  if (s < 86400) return unit(Math.floor(s / 3600), "hour");
  if (s < 86400 * 30) return unit(Math.floor(s / 86400), "day");
  if (s < 86400 * 365) return unit(Math.floor(s / (86400 * 30)), "month");
  return unit(Math.floor(s / (86400 * 365)), "year");
}

/** Foto de perfil: primero la API de terceros (por ID), luego el avatar de Discord (el tuyo sale de tu sesion; el de otros, del hash que da la API),
 *  luego el avatar por defecto de su cuenta y, si nada carga, la inicial del nombre. */
function avatarFor(id, mine, hash = null) {
  return avatarImg(id, { hash: mine ? state.user.avatar : hash, cls: "pavatar", name: state.names.get(id) || "?", withDefault: true });
}

function gearIcon(kind, uuid, name = "") {
  const fallback = h("span", { class: "fallback" }, String(name).replace(/^\[[^\]]*\]\s*/, "").slice(0, 2));
  const img = h("img", { src: kind === "weapon" ? weaponImageUrl(uuid) : unipartImageUrl(uuid), alt: "", loading: "lazy", draggable: "false" });
  img.addEventListener("error", () => img.replaceWith(fallback));
  return img;
}

const weaponName = (uuid) => state.weaponByUuid.get(Number(uuid))?.name || `#${uuid}`;
const openLink = (url) => { try { sdk.commands.openExternalLink({ url }); } catch { window.open(url, "_blank", "noopener"); } };
const q = (text) => String(text).trim().toLowerCase();

/** Pestanas: ``items`` = [[clave, texto]]. */
function tabBar(items, active, onPick) {
  return h("div", { class: "ptabs", role: "tablist" }, items.map(([key, text]) => h("button", {
    class: `ptab${key === active ? " on" : ""}`, role: "tab", "aria-selected": String(key === active), onClick: () => onPick(key) }, text)));
}

/** Fila "etiqueta + control" de las filas de edicion y de la build. */
const field = (label, control, off = false) => h("div", { class: `dfield${off ? " off" : ""}` }, h("span", { class: "dlabel" }, label), control);
/** Opciones numericas ``0..max`` para un dropdown; ``zero`` cambia el texto del 0. */
const numberOptions = (max, zero = "0") => Array.from({ length: max + 1 }, (_, n) => ({ value: String(n), label: n === 0 ? zero : String(n) }));
const UNCLAIMED = "Unclaimed weapon - Level up first!";

// ---------------------------------------------------------------- filtros y tooltips
const cap = (text) => String(text).charAt(0).toUpperCase() + String(text).slice(1);
const STAR = (t) => `${t}★`;
/** Nombre del tipo de arma de un personaje (por el id de tipo que comparten sus armas en calc.json). */
function charWeaponType(char) {
  if (!state.typeNames) {
    state.typeNames = new Map();
    for (const w of state.weapons) { const t = state.calc.weapons[w.uuid]?.t; if (t !== undefined && !state.typeNames.has(String(t))) state.typeNames.set(String(t), w.type); }
  }
  const t = state.calc.chars[char.uuid]?.t;
  return t === undefined || t === "" ? null : state.typeNames.get(String(t)) || null;
}
const uniq = (list) => [...new Set(list.filter((v) => v !== null && v !== undefined && v !== ""))];

/** Grupos de filtros de cada lista. ``owned`` (opcional) anade "Unlocked only" en la vista de perfil. */
export function filterGroups(kind, { owned = false } = {}) {
  const group = (key, label, values, fmt = String) => ({ key, label, options: values.map((v) => [v, fmt(v)]), selected: new Set() });
  const wtypes = uniq(kind === "characters" ? state.roster.map(charWeaponType) : state.weapons.map((w) => w.type)).sort();
  const tiers = uniq((kind === "characters" ? state.roster.map((c) => c.rarity) : state.weapons.map((w) => w.tier))).sort((a, b) => b - a);
  const out = [];
  if (owned) out.push(group("owned", "Status", ["owned"], () => "Unlocked only"));
  if (kind === "characters") out.push(group("element", "Element", uniq(state.roster.flatMap((c) => c.element || [])).sort(), cap));
  out.push(group("tier", "Tier", tiers, STAR), group("wtype", "Weapon type", wtypes));
  return out;
}

/** Valores de un personaje / arma para cada grupo de filtro; ``isOwned(item)`` solo se usa en la vista de perfil. */
export const filterValues = (kind, isOwned = () => true) => (item, key) => {
  if (key === "owned") return isOwned(item) ? ["owned"] : [];
  if (key === "element") return item.element || [];
  if (key === "tier") return [kind === "characters" ? item.rarity : item.tier];
  return [kind === "characters" ? charWeaponType(item) : item.type];
};

/** Boton "Filter(s): N" (estilo STYLE) que abre el dialogo con un boton por filtro. */
function filterButton(getGroups, repaint) {
  const btn = h("button", { class: "abtn pfilter", onClick: () => openFilterDialog(getGroups(), () => { repaint(); label(); }) });
  const label = () => { btn.textContent = `Filter(s): ${countActive(getGroups())}`; };
  btn.refresh = label;
  label();
  return btn;
}

const STAT_LINES = [["Hp", "❤️HP"], ["Attack", "💥ATK"], ["Defense", "🛡️DEF"], ["Speed", "🥾SPD"]];
const statLines = (stats, keys = STAT_LINES, plus = false) => keys.filter(([k]) => stats?.[k] !== undefined).map(([k, name]) => `${name}: ${plus ? "+" : ""}${stats[k]}`);

/** Datos de un arma equipada: "·Ascension: 4 ·Amplify: 100/100 ·Level: 100/100" y debajo "❤️HP: +n 💥ATK: +n 🛡️DEF: +n". */
function weaponData(weapon) {
  return h("div", { class: "wdata" },
    h("span", {}, `·Ascension: ${weapon.stage}`), h("span", {}, `·Amplify: ${weapon.amp}/100`), h("span", {}, `·Level: ${weapon.level || 1}/${MAX_LEVEL}`),
    h("p", { class: "wstats" }, ...statLines(weaponStats(state.calc, weapon), WEAPON_STAT_LINES, true).map((line) => h("span", {}, line))));
}
const BLANK = "\u00a0";
const WEAPON_STAT_LINES = STAT_LINES.slice(0, 3);

/** Texto del tooltip de un personaje (con o sin Potential) a partir de su ficha de la cuenta. */
export function characterTip(char, unit, hasPot, stats) {
  if (!unit) return { title: char.prefix || char.name, titleColor: charColor(char), sub: char.name, lines: ["Not unlocked"] };
  return { title: char.prefix || char.name, titleColor: charColor(char), sub: char.name, align: "left", lines: [BLANK, `·Ascension: ${unit.dupes}/${MAX_DUPES}`,
    ...(hasPot ? [`·Potential: ${unit.potential}/${MAX_POTENTIAL}`] : []), `·Level: ${unit.level || 1}/${MAX_LEVEL}`, BLANK, ...statLines(stats)] };
}

/** Texto del tooltip de un arma. */
export function weaponTip(w, g) {
  if (!g) return { title: w.base || w.name, titleColor: WEAPON_COLOR, sub: w.type, lines: ["Not unlocked"] };
  return { title: w.base || w.name, titleColor: WEAPON_COLOR, sub: w.type, align: "left", lines: [BLANK, `·Ascension: ${g.stage}/4`, `·Amplify: ${g.amp}/100`, `·Level: ${g.level || 1}/${MAX_LEVEL}`,
    BLANK, ...statLines(weaponStats(state.calc, { id: String(w.uuid), level: g.level, stage: g.stage, amp: g.amp }), WEAPON_STAT_LINES)] };
}

// ---------------------------------------------------------------- stats de una build
function statsPanel(stats, against = null) {
  const diff = against ? statDiff(stats, against) : {};
  return h("div", { class: "stp" }, STAT_ROWS.map(([key, name]) => {
    const d = diff[key];
    const pct = key === "CriticalRate" || key === "CriticalDamage";
    return h("div", { class: "str" }, h("span", {}, name), h("b", {}, stats ? `${stats[key]}${pct ? "%" : ""}` : "-"),
      d ? h("i", { class: d > 0 ? "up" : "down" }, `${d > 0 ? "+" : ""}${d}`) : null);
  }));
}

const pieceText = (piece) => (piece ? `${piece.rarity}★ ${pieceLabel(state.calc, piece)}` : "-");
const seriesLabel = (series) => state.unipart.get(state.calc.series[series]?.m)?.type || `Series ${series}`;

/** Dialogo "Reveal build": arma + 3 grupos de uniparts con los stats de cada uno. */
function revealBuild(profile, char) {
  const cid = String(char.uuid);
  const report = characterReport(state.calc, profile, cid);
  const w = report.weapon;
  const body = [
    h("div", { class: "bwep" }, w ? gearIcon("weapon", w.id, weaponName(w.id)) : h("span", { class: "fallback" }, "-"),
      h("div", {}, h("small", {}, "Weapon"), h("b", {}, w ? weaponName(w.id) : "No weapon equipped"))),
    ...(w ? [weaponData(w)] : []),
    h("hr", {}),
  ];
  report.build.groups.forEach((group, g) => {
    if (!group.series) { body.push(h("p", { class: "bgroup off" }, `Unipart ${g + 1}: empty`), h("hr", {})); return; }
    const mat = state.calc.series[group.series];
    body.push(
      h("div", { class: `bgroup${g === report.best ? " best" : ""}` }, gearIcon("unipart", mat.m, "U"),
        h("div", {}, h("b", {}, `Unipart ${g + 1}`), h("small", {}, seriesLabel(group.series)), g === report.best ? h("em", {}, "best group") : null)),
      h("div", { class: "bpieces" }, SLOTS.map((slot, i) => h("span", {}, `${SLOT_NAMES[slot]}: ${pieceText(group.pieces[i])}`))),
      statsPanel(report.groups[g]), h("hr", {}));
  });
  dialog(charName(char), body, (close) => [h("button", { class: "btn", onClick: close }, "Close")], { cls: "left buildview" });
}

// ---------------------------------------------------------------- ver perfil
const RANK_LETTERS = ["S", "A", "B", "C"];

/** ``opts.userId``: perfil de otro jugador (sin esto, el tuyo). */
export async function profileScreen(app, opts = {}) {
  const id = String(opts.userId ?? state.user.id);
  const mine = id === String(state.user.id);
  mount(app, h("div", { class: "screen prof" }));
  let profile;
  try {
    profile = await withLoading(loadProfile(id, !mine));
  } catch (err) {
    stopAllLoading();
    return errorScreen(app, err, mine ? "Couldn't load your profile." : `Couldn't load the profile of ${state.names.get(id) || id}.`);
  }
  const name = mine ? state.user.username : state.names.get(id) || id;
  const data = state.calc;
  const savedTab = prefGet("profile.tab", "roster");
  const tab = { key: ["roster", "characters", "weapons"].includes(savedTab) ? savedTab : "roster", text: "" };
  const filters = {
    roster: [{ key: "rank", label: "Rank", options: RANK_LETTERS.map((r) => [r, r]), selected: new Set() }],
    characters: filterGroups("characters", { owned: true }),
    weapons: filterGroups("weapons", { owned: true }),
  };
  const savedFilters = prefGet("profile.filters", {});
  for (const key of Object.keys(filters)) applyFilterSelection(filters[key], savedFilters?.[key]);
  const persistFilters = () => {
    const out = {};
    for (const [key, groups] of Object.entries(filters)) {
      out[key] = {};
      for (const group of groups) if (group.selected.size) out[key][group.key] = [...group.selected];
    }
    prefSet("profile.filters", out);
  };
  const reports = new Map();
  const reportOf = (uuid) => { if (!reports.has(uuid)) reports.set(uuid, characterReport(data, profile, String(uuid))); return reports.get(uuid); };
  const ownedChars = state.roster.filter((c) => profile.units[c.uuid]);

  const list = h("div", { class: "plist" });
  const box = scrollbox(list, "fill");
  const filterBtn = filterButton(() => filters[tab.key], () => { persistFilters(); paint(); });
  const input = h("input", { type: "search", class: "psearch", placeholder: "Search", onInput: (event) => { tab.text = q(event.target.value); paint(); } });

  function rosterRow(char) {
    const r = reportOf(char.uuid);
    return h("div", { class: "prow", "data-name": q(charName(char)) },
      h("div", { class: "cell", "data-uuid": char.uuid }, unitIcon(char)),
      h("div", { class: "pinfo" },
        marquee(h("small", { style: charColor(char) ? `color:${charColor(char)}` : null }, char.prefix), " ", h("strong", {}, char.name)),
        h("div", { class: "rbar" }, h("div", { class: "rtrack" }, h("i", { style: `width:${(r.progress * 100).toFixed(1)}%` })),
          h("b", { class: "rletter", style: `color:${RANK_COLORS[r.rank]}` }, r.rank)),
        h("button", { class: "abtn reveal", onClick: () => revealBuild(profile, char) }, marquee("Reveal build"))));
  }

  const ownedChar = (c) => Boolean(profile.units[c.uuid]);
  const ownedWeapon = (w) => Boolean(profile.gear[w.uuid]);
  function paint() {
    const text = tab.text;
    let nodes;
    list.className = `plist ${tab.key}`;
    if (tab.key === "roster") {
      nodes = ownedChars.filter((c) => passes(filters.roster, c, (item, key) => [reportOf(item.uuid).rank]) && (!text || q(charName(c)).includes(text))).map(rosterRow);
      if (!nodes.length) nodes = [h("p", { class: "hint pempty" }, ownedChars.length ? "No units match." : "No units yet.")];
    } else if (tab.key === "characters") {
      const values = filterValues("characters", ownedChar);
      nodes = [h("div", { class: "grid pgrid" }, state.roster.filter((c) => passes(filters.characters, c, values) && (!text || q(charName(c)).includes(text))).map((c) =>
        h("div", { class: `cell${ownedChar(c) ? "" : " locked"}`, role: "button", "data-uuid": c.uuid }, unitIcon(c))))];
    } else {
      const values = filterValues("weapons", ownedWeapon);
      nodes = [h("div", { class: "grid pgrid" }, state.weapons.filter((w) => passes(filters.weapons, w, values) && (!text || q(w.name).includes(text))).map((w) =>
        h("div", { class: `cell${ownedWeapon(w) ? "" : " locked"}`, role: "button", "data-uuid": w.uuid }, gearIcon("weapon", w.uuid, w.name))))];
    }
    list.replaceChildren(...nodes);
    filterBtn.refresh();
    box.view.scrollTop = 0;
    fitMarquees(list);
  }
  attachTooltips(list, (uuid) => {
    const c = state.byUuid.get(uuid);
    if (c) return characterTip(c, profile.units[uuid], hasPotential(data, String(uuid)), profile.units[uuid] ? reportOf(uuid).stats : null);
    const w = state.weaponByUuid.get(uuid);
    return w ? weaponTip(w, profile.gear[uuid]) : null;
  });

  const tabs = h("div", { class: "ptabhost" });
  const drawTabs = () => tabs.replaceChildren(tabBar([["roster", "ROSTER"], ["characters", "CHARACTERS"], ["weapons", "WEAPONS"]], tab.key, (key) => { tab.key = key; prefSet("profile.tab", key); drawTabs(); paint(); }));
  drawTabs();

  // ---- carnet de la cuenta
  const top = mine
    ? h("button", { class: "asearch", onClick: () => openAccountSearch((p) => { state.names.set(String(p.userId), p.username); go("profile", { userId: p.userId }); }) }, icon("search"), marquee("SEARCH"))
    : h("button", { class: "asearch", onClick: () => go("profile") }, marquee("CLOSE THIS PROFILE"));
  const share = h("button", { class: "abtn share", onClick: async () => toast(await copyText(`https://discord.com/activities/${ACTIVITY_ID}?referrer_id=${id}`) ? "Profile link copied" : "Couldn't copy the link") }, icon("share"), marquee("Share profile"));
  const open = h("button", { class: "abtn open", onClick: () => openLink(`https://discord.com/users/${id}`) }, icon("person_search"), marquee("Open profile"));
  const idCard = h("div", { class: "idcard" },
    avatarFor(id, mine, profile.avatar),
    h("div", { class: "idinfo" },
      h("p", {}, h("b", {}, "NAME: "), `@${name}`), h("p", {}, h("b", {}, "UUID: "), id),
      h("p", {}, h("b", {}, "Characters: "), `${ownedChars.length}/${state.roster.length}`),
      h("p", {}, h("b", {}, "Weapons: "), `${Object.keys(profile.gear).length}/${state.weapons.length}`)),
    h("div", { class: "idbtns" }, share, open));
  const side = h("div", { class: "aside" },
    h("button", { class: "abtn use", onClick: () => go("squad", { mode: "profile", accountId: id }) }, icon("tactic"), marquee("Use this roster")),
    mine && h("button", { class: "abtn edit", onClick: () => go("profileEdit") }, icon("dashboard_customize"), marquee("Edit")),
    mine && h("button", { class: "abtn del", onClick: () => confirmDelete(), title: "Delete my data" }, icon("delete_forever"), marquee("Delete my data")));
  const card = h("section", { class: "acct", "aria-label": "Account" },
    top, h("div", { class: "arow" }, idCard, side),
    h("div", { class: "awhen" }, icon("manage_history"), h("span", {}, `Last change made ${timeAgo(profile.edit)}`)));

  mount(app, h("div", { class: "screen prof" },
    h("div", { class: "pback" }, header(() => go("home"), "PROFILE")),
    card,
    h("section", { class: "gpanel" }, tabs, h("div", { class: "pfbar" }, input, filterBtn), box)));
  paint();
}

// ---------------------------------------------------------------- editar perfil
const clone = (value) => JSON.parse(JSON.stringify(value));

export async function profileEditScreen(app) {
  const original = await loadProfile(undefined, false);
  const units = clone(original.units), gear = clone(original.gear), saves = clone(original.save);
  // Una build solo guarda el arma si esta reclamada (nivel > 0): elegir un arma sin reclamar en el editor no deja una referencia suelta.
  const savedBuilds = () => {
    const out = {};
    for (const [cid, build] of Object.entries(saves)) {
      const kept = build.weapon && !gear[build.weapon] ? { ...build, weapon: 0 } : build;
      if (!isEmptyBuild(kept)) out[cid] = kept;
    }
    return out;
  };
  const snapshot = () => [packUnits(units), packGear(gear), packSave(savedBuilds())];
  const saved = snapshot().join("|");
  const dirty = () => snapshot().join("|") !== saved;
  const data = state.calc;
  const savedView = prefGet("profile.editTab", "characters");
  const view = { key: savedView === "weapons" ? "weapons" : "characters", text: "" };

  const message = h("span", { class: "hint" });
  const counter = h("span", { class: "hint" });
  const save = h("button", { class: "savebtn" }, icon("check_circle"), marquee("SAVE CHANGES"));
  const sync = () => {
    save.disabled = !dirty();
    save.classList.toggle("pulse", dirty());              // parpadea mientras haya cambios sin guardar
    counter.textContent = view.key === "characters" ? `${Object.keys(units).length} / ${state.roster.length} claimed` : `${Object.keys(gear).length} / ${state.weapons.length} claimed`;
  };

  const claimBtn = (text, onClick) => h("button", { class: "abtn claim", onClick }, marquee(text));

  const xBtn = (title, onClick) => h("button", { class: "xbtn", title, "aria-label": title, onClick }, icon("close"));
  const nameLine = (prefixText, color, name, withX) => h("div", { class: `ename${withX ? " x" : ""}` }, marquee(h("small", { style: color ? `color:${color}` : null }, prefixText), " ", h("strong", {}, name)));

  const weaponRows = new Map();                            // uuid del arma -> fila de la lista (se repinta si el arma se edita desde una build)

  /** Level / Ascension / Amplify de un arma, en dropdowns. Level 0 = arma sin reclamar: Ascension y Amplify quedan en 0 y desactivados.
   *  Subir el nivel de un arma sin reclamar la reclama; volver a 0 la quita. ``redraw``: repinta la vista que la llama (la fila de la lista se repinta sola).
   *  ``keepFor``: personaje cuya build conserva el arma elegida aunque quede sin reclamar (las demas builds la sueltan). */
  function weaponFields(wid, redraw = null, keepFor = null) {
    const g = gear[wid];
    const changed = () => { sync(); weaponRows.get(wid)?.redraw(); redraw?.(); };
    const setLevel = (v) => {
      const level = Number(v);
      if (!level) {
        delete gear[wid];
        for (const [cid, build] of Object.entries(saves)) if (String(build.weapon) === wid && cid !== keepFor) build.weapon = 0;
      } else if (g) g.level = level;
      else gear[wid] = { level, stage: 0, amp: 0, dupes: 0 };
      changed();
    };
    return [
      field("Level", dropdown({ label: "Weapon level", cls: "wrap", value: String(g?.level ?? 0), options: numberOptions(MAX_LEVEL, UNCLAIMED), onChange: setLevel })),
      field("Ascension", dropdown({ label: "Weapon ascension", value: String(g?.stage ?? 0), disabled: !g, options: numberOptions(4), onChange: (v) => { g.stage = Number(v); changed(); } }), !g),
      field("Amplify", dropdown({ label: "Weapon amplify", value: String(g?.amp ?? 0), disabled: !g, options: numberOptions(100), onChange: (v) => { g.amp = Number(v); changed(); } }), !g),
    ];
  }

  function characterRow(char) {
    const cid = String(char.uuid);
    const row = h("div", { class: "erow", "data-name": q(charName(char)) });
    row.item = char;
    const draw = () => {
      const u = units[cid];
      const pot = hasPotential(data, cid);
      row.classList.toggle("locked", !u);
      row.replaceChildren(
        h("div", { class: "cell" }, unitIcon(char)),
        h("div", { class: "einfo" },
          nameLine(char.prefix, charColor(char), char.name, Boolean(u)),
          field("Ascension", dropdown({ label: "Ascension", value: String(u?.dupes ?? 0), disabled: !u, options: numberOptions(MAX_DUPES), onChange: (v) => { u.dupes = Number(v); sync(); draw(); } }), !u),
          field("Potential", dropdown({ label: "Potential", value: String(u?.potential ?? 0), disabled: !u || !pot, options: numberOptions(MAX_POTENTIAL), onChange: (v) => { u.potential = Number(v); sync(); draw(); } }), !u || !pot),
          field("Level", dropdown({ label: "Level", value: String(u?.level ?? 0), disabled: !u, options: numberOptions(MAX_LEVEL), onChange: (v) => { u.level = Number(v); sync(); draw(); } }), !u),
          h("div", { class: "eslot" }, u
            ? h("button", { class: "abtn build", onClick: () => buildEditor(char) }, marquee("Build character"))
            : claimBtn("Claim character", () => { units[cid] = { dupes: 0, potential: 0, level: 1 }; draw(); sync(); }))),
        ...(u ? [xBtn("Remove this character", () => { delete units[cid]; delete saves[cid]; draw(); sync(); })] : []));
      fitMarquees(row);
    };
    draw();
    return row;
  }

  function weaponRow(w) {
    const wid = String(w.uuid);
    const row = h("div", { class: "erow", "data-name": q(w.name) });
    row.item = w;
    const draw = () => {
      const g = gear[wid];
      row.classList.toggle("locked", !g);
      const own = g ? weaponStats(data, { id: wid, level: g.level, stage: g.stage, amp: g.amp }) : null;
      row.replaceChildren(
        h("div", { class: "cell" }, gearIcon("weapon", w.uuid, w.name)),
        h("div", { class: "einfo" },
          nameLine(w.type, WEAPON_COLOR, w.base || w.name, Boolean(g)),
          ...weaponFields(wid),
          h("div", { class: "eslot" }, g
            ? h("p", { class: "wstats" }, ...statLines(own, WEAPON_STAT_LINES, true).map((line) => h("span", {}, line)))
            : claimBtn("Claim weapon", () => { gear[wid] = { level: 1, stage: 0, amp: 0, dupes: 0 }; draw(); sync(); }))),
        ...(g ? [xBtn("Remove this weapon", () => { delete gear[wid]; for (const b of Object.values(saves)) if (String(b.weapon) === wid) b.weapon = 0; draw(); sync(); })] : []));
      fitMarquees(row);
    };
    row.redraw = draw;
    weaponRows.set(wid, row);
    draw();
    return row;
  }

  const rows = { characters: null, weapons: null };
  const list = h("div", { class: "elist" });
  const box = scrollbox(list, "fill");
  const filters = { characters: filterGroups("characters"), weapons: filterGroups("weapons") };
  const savedEditFilters = prefGet("profile.editFilters", {});
  for (const key of Object.keys(filters)) applyFilterSelection(filters[key], savedEditFilters?.[key]);
  const persistFilters = () => {
    const out = {};
    for (const [key, groups] of Object.entries(filters)) {
      out[key] = {};
      for (const group of groups) if (group.selected.size) out[key][group.key] = [...group.selected];
    }
    prefSet("profile.editFilters", out);
  };
  const filterBtn = filterButton(() => filters[view.key], () => { persistFilters(); paint(); });
  function paint() {
    rows.characters ??= state.roster.map(characterRow);
    rows.weapons ??= state.weapons.map(weaponRow);
    const text = view.text;
    for (const row of [...rows.characters, ...rows.weapons]) row.hidden = true;
    const shown = rows[view.key];
    const values = filterValues(view.key);
    for (const row of shown) row.hidden = (Boolean(text) && !row.dataset.name.includes(text)) || !passes(filters[view.key], row.item, values);
    list.replaceChildren(...shown);
    box.view.scrollTop = 0;
    filterBtn.refresh();
    fitMarquees(list);
    sync();
  }
  const tabs = h("div", { class: "ptabhost" });
  const drawTabs = () => tabs.replaceChildren(tabBar([["characters", "CHARACTERS"], ["weapons", "WEAPONS"]], view.key, (key) => { view.key = key; prefSet("profile.editTab", key); drawTabs(); paint(); }));
  drawTabs();
  const input = h("input", { type: "search", class: "psearch", placeholder: "Search", onInput: (event) => { view.text = q(event.target.value); paint(); } });

  // ---- Build character: arma (con sus datos) + 3 grupos de uniparts con Stat Type / Value por pieza, sus stats y la diferencia entre grupos
  function buildEditor(char) {
    const cid = String(char.uuid);
    saves[cid] ??= emptyBuild();
    const build = saves[cid];
    const body = h("div", { class: "bedit" });
    const compare = [1, 0, 0];                              // con que grupo se compara cada uno
    const draw = () => {
      const profileNow = { units, gear, save: saves };
      const canUseWeapon = weaponAllowed(data, cid);
      const canUseParts = unipartsAllowed(data, cid, units[cid]);
      if (!canUseWeapon) build.weapon = 0;
      if (!canUseParts) build.groups.forEach((group) => { group.series = 0; group.pieces = [null, null, null]; });
      const weapon = equippedWeapon(profileNow, build);
      const stats = build.groups.map((g) => (g.series && canUseParts ? compute(data, cid, units[cid], weapon, g) : null));
      // Todas las armas que este personaje puede equipar (reclamadas primero), no solo las de la cuenta.
      const fitting = Object.keys(data.weapons).filter((wid) => state.weaponByUuid.has(Number(wid)) && weaponFits(data, cid, wid))
        .map((wid) => ({ value: wid, label: weaponName(wid), group: gear[wid] ? "CLAIMED" : "NOT CLAIMED" }))
        .sort((a, b) => (a.group === b.group ? 0 : a.group === "CLAIMED" ? -1 : 1) || a.label.localeCompare(b.label, "en", { sensitivity: "base", numeric: true }));
      const wsel = dropdown({ label: "Weapon", value: String(build.weapon || 0), placeholder: canUseWeapon ? "- No weapon -" : "- Disabled for this character -", disabled: !canUseWeapon,
        options: [{ value: "0", label: "- No weapon -" }, ...fitting],
        onChange: (v) => { build.weapon = Number(v) || 0; sync(); draw(); } });
      const nodes = [h("div", { class: "bwep" }, build.weapon ? gearIcon("weapon", build.weapon, weaponName(build.weapon)) : h("span", { class: "fallback" }, "-"),
        h("div", { class: "grow" }, h("small", {}, "Weapon"), wsel))];
      if (build.weapon && canUseWeapon) nodes.push(h("div", { class: "bwfields" }, ...weaponFields(String(build.weapon), draw, cid)));
      if (weapon) nodes.push(weaponData(weapon));
      nodes.push(h("hr", {}));
      build.groups.forEach((group, g) => {
        const mat = group.series ? data.series[group.series] : null;
        const ssel = dropdown({ label: `Unipart ${g + 1} material`, value: String(group.series || 0), placeholder: canUseParts ? "- Empty -" : "- Locked at current potential -", disabled: !canUseParts,
          options: [{ value: "0", label: "- Empty -" }, ...Object.keys(data.series).map((sid) => ({ value: sid, label: seriesLabel(sid) })).sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base", numeric: true }))],
          onChange: (v) => { group.series = Number(v) || 0; if (!group.series) group.pieces = [null, null, null]; sync(); draw(); } });
        const pieces = SLOTS.map((slot, i) => {
          const piece = group.pieces[i];
          const typeDd = dropdown({ label: `${SLOT_NAMES[slot]} stat type`, value: piece ? String(piece.def) : "", placeholder: "Stat Type", disabled: !group.series || !canUseParts,
            options: [{ value: "", label: "- None -" }, ...statTypes(data, slot).map((t) => ({ value: t.def, label: t.label }))],
            onChange: (v) => {
              if (!v) group.pieces[i] = null;
              else if (!piece || String(piece.def) !== v) { const best = valueOptions(data, v)[0]; group.pieces[i] = best ? { def: Number(v), rarity: best.rarity, vi: best.vi } : null; }
              sync(); draw();
            } });
          const valueDd = dropdown({ label: `${SLOT_NAMES[slot]} value`, value: piece ? `${piece.rarity}.${piece.vi}` : "", placeholder: "Value", disabled: !piece || !canUseParts,
            options: piece ? valueOptions(data, piece.def).map((o) => ({ value: `${o.rarity}.${o.vi}`, group: `${o.rarity} STARS`, label: pieceValueText(data, { def: piece.def, rarity: o.rarity, vi: o.vi }) })) : [],
            onChange: (v) => { const [rarity, vi] = v.split(".").map(Number); group.pieces[i] = { def: piece.def, rarity, vi }; sync(); draw(); } });
          return h("div", { class: "bpiece" }, h("b", { class: "bslot" }, SLOT_NAMES[slot]), typeDd, valueDd);
        });
        const against = compare[g] !== g && stats[compare[g]] ? stats[compare[g]] : null;
        const cmp = dropdown({ label: "Compare with", cls: "cmp", value: String(compare[g]),
          options: Array.from({ length: GROUPS }, (_, k) => ({ value: String(k), label: k === g ? "No comparison" : `Compare with Unipart ${k + 1}` })),
          onChange: (v) => { compare[g] = Number(v); draw(); } });
        nodes.push(h("div", { class: "bgroup" }, mat ? gearIcon("unipart", mat.m, "U") : h("span", { class: "fallback" }, "-"),
          h("div", { class: "grow" }, h("b", {}, `Unipart ${g + 1}`), ssel)),
        h("div", { class: "bpieces edit" }, pieces),
        ...(stats[g] ? [statsPanel(stats[g], against), cmp] : [h("p", { class: "hint" }, canUseParts ? "Pick a material to see the stats." : "Uniparts are unavailable at the current potential.")]), h("hr", {}));
      });
      const keep = body.parentElement?.scrollTop;
      body.replaceChildren(...nodes);
      if (keep !== undefined) body.parentElement.scrollTop = keep;
    };
    draw();
    dialog(charName(char), [body], (close) => [h("button", { class: "btn", onClick: () => { if (isEmptyBuild(build)) delete saves[cid]; sync(); close(); } }, "Close")], { cls: "left buildedit" });
  }

  save.addEventListener("click", async () => {
    save.disabled = true;
    message.textContent = "Saving…";
    try {
      const [unit, gearText, saveText] = snapshot();
      await saveProfile({ unit, gear: gearText, save: saveText });
      state.profiles.delete(String(state.user.id));
      await loadProfile(undefined, true);
      message.textContent = "Saved ✔ (the bot will see it in a few minutes)";
      setTimeout(() => go("profile"), 900);
    } catch (err) {
      message.textContent = err.message;
      sync();
    }
  });

  mount(app, h("div", { class: "screen editprof" },
    header(() => go("profile"), "EDIT PROFILE", userChip(state.user)),
    h("div", { class: "bar savebar" }, save, counter, message),
    h("section", { class: "gpanel" }, tabs, h("div", { class: "pfbar" }, input, filterBtn), box)));
  paint();
}


// ---------------------------------------------------------------- borrar perfil (con CAPTCHA)
const CAPTCHA_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";       // sin 0/O/1/I para no confundir
export function makeCaptcha(length = 8, random = (n) => crypto.getRandomValues(new Uint32Array(n))) {
  return Array.from(random(length), (n) => CAPTCHA_CHARS[n % CAPTCHA_CHARS.length]).join("");
}

function confirmDelete() {
  const captcha = makeCaptcha();
  const input = h("input", { class: "captcha-in", type: "text", maxlength: "8", spellcheck: "false", autocomplete: "off", autocapitalize: "characters", placeholder: "Type the CAPTCHA" });
  const proceed = h("button", { class: "btn" }, "Proceed");
  proceed.disabled = true;
  const status = h("p", { class: "hint dstatus" });
  input.addEventListener("input", () => { proceed.disabled = input.value.trim().toUpperCase() !== captcha; });
  dialog("YOU ARE ABOUT TO DELETE YOUR PROFILE!", [
    h("p", {}, "This will permanently delete all data associated with your Discord profile and prevent it from being found by the search system in both Activity and the Discord Bot."),
    h("p", {}, "ℹ️ Deletion from both sides may take up to 48 hours for the database to synchronize the data."),
    h("p", {}, "If you wish to proceed, enter this CAPTCHA and click \"Proceed\"."),
    h("div", { class: "captcha", "aria-label": "CAPTCHA" }, captcha),
    input, status,
  ], (close) => [
    h("button", { class: "btn", onClick: close }, "Wait, no!"),
    Object.assign(proceed, { onclick: async () => {
      if (input.value.trim().toUpperCase() !== captcha) return;
      proceed.disabled = true; input.disabled = true; status.textContent = "Deleting…";
      try {
        await deleteProfile();
        const mineId = String(state.user.id);
        state.profiles.delete(mineId);
        state.ownedBy.delete(mineId);
        state.meta.delete(mineId);
        await forgetOwnProfile();
        close();
        go("home");
        toast("Your profile was deleted");
      } catch (err) {
        status.textContent = `Couldn't delete: ${err.message}`;
        input.disabled = false; proceed.disabled = false;
      }
    } }),
  ]);
  input.focus();
}
