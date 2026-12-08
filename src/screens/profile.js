import { emptyBuild, emptyGroup, GROUPS, isEmptyBuild, MAX_DUPES, MAX_POTENTIAL, packGear, packSave, packUnits } from "../../shared/profileCodec.js";
import { compute, pieceLabel, pieceOptions, SLOT_NAMES, SLOTS, weaponFits } from "../../shared/stats.js";
import { deleteProfile, saveProfile } from "../api.js";
import { h, mount } from "../dom.js";
import { openAccountSearch } from "../accountSearch.js";
import { sdk } from "../discord.js";
import { icon } from "../icons.js";
import { stopAllLoading, withLoading } from "../loading.js";
import { characterReport, compatibleWeapons, equippedWeapon, hasPotential, statDiff } from "../profileModel.js";
import { RANK_COLORS } from "../rank.js";
import { unipartImageUrl, weaponImageUrl } from "../remote.js";
import { errorScreen } from "./error.js";
import { charColor, charName, go, loadProfile, state } from "../state.js";
import { attachTooltips, copyText, dialog, fitMarquees, header, marquee, scrollbox, toast, unitIcon, userChip } from "../ui.js";
import { avatarUrl } from "../user.js";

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

/** Avatar de Discord; de otros jugadores solo conocemos su ID, asi que se muestra el avatar por defecto de su cuenta. */
function avatarFor(id, mine) {
  const url = mine ? avatarUrl(state.user) : null;
  const fallback = `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(id) >> 22n) % 6n)}.png`;
  const img = h("img", { class: "pavatar", src: url || fallback, alt: "" });
  img.addEventListener("error", () => { if (img.src !== fallback) img.src = fallback; });
  return img;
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

/** Slider propio con el numero DENTRO. Si se mantiene pulsado 3 segundos, avanza mas lento (control fino). */
export function slider({ label, min, max, value, onChange, hold = 3000 }) {
  let current = value, fine = false, timer = 0, anchorX = 0, anchorValue = 0, lastX = 0, dragging = false;
  const fill = h("div", { class: "sl-fill" });
  const num = h("span", { class: "sl-num" });
  const track = h("div", { class: "sl-track", role: "slider", tabindex: "0", "aria-label": label, "aria-valuemin": min, "aria-valuemax": max }, fill, num);
  const paint = () => {
    const ratio = max > min ? (current - min) / (max - min) : 0;
    fill.style.width = `${(ratio * 100).toFixed(2)}%`;
    num.textContent = String(current);
    track.setAttribute("aria-valuenow", String(current));
    track.classList.toggle("fine", fine);
  };
  const set = (v) => {
    v = Math.max(min, Math.min(max, Math.round(v)));
    if (v === current) return;
    current = v; paint(); onChange(v);
  };
  const fromX = (x) => {
    const r = track.getBoundingClientRect();
    return min + ((x - r.left) / Math.max(1, r.width)) * (max - min);
  };
  const stop = () => { clearTimeout(timer); dragging = false; fine = false; paint(); };
  track.addEventListener("pointerdown", (event) => {
    dragging = true; fine = false; lastX = event.clientX;
    try { track.setPointerCapture(event.pointerId); } catch { /* sin captura tambien funciona */ }
    set(fromX(event.clientX));
    clearTimeout(timer);
    timer = setTimeout(() => { fine = true; anchorX = lastX; anchorValue = current; paint(); }, hold);   // 3 s pulsado: modo lento
  });
  track.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    lastX = event.clientX;
    if (!fine) set(fromX(event.clientX));
    else set(anchorValue + ((event.clientX - anchorX) / Math.max(1, track.getBoundingClientRect().width)) * (max - min) * 0.15);
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) track.addEventListener(name, stop);
  track.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (step) { event.preventDefault(); set(current + step); }
  });
  paint();
  return h("label", { class: "slider" }, h("span", { class: "sl-label" }, label), track);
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
    profile = await withLoading(loadProfile(id, true));
  } catch (err) {
    stopAllLoading();
    return errorScreen(app, err, mine ? "Couldn't load your profile." : `Couldn't load the profile of ${state.names.get(id) || id}.`);
  }
  const name = mine ? state.user.username : state.names.get(id) || id;
  const data = state.calc;
  const tab = { key: "roster", text: "", ranks: new Set(RANK_LETTERS), onlyOwned: false };
  const reports = new Map();
  const reportOf = (uuid) => { if (!reports.has(uuid)) reports.set(uuid, characterReport(data, profile, String(uuid))); return reports.get(uuid); };
  const ownedChars = state.roster.filter((c) => profile.units[c.uuid]);

  const list = h("div", { class: "plist" });
  const box = scrollbox(list, "fill");
  const filterBtn = h("button", { class: "pfilter", onClick: () => openFilters() });
  const input = h("input", { type: "search", class: "psearch", placeholder: "Search", onInput: (event) => { tab.text = q(event.target.value); paint(); } });

  const activeFilters = () => (tab.key === "roster" ? RANK_LETTERS.length - tab.ranks.size : tab.onlyOwned ? 1 : 0);
  function openFilters() {
    const options = tab.key === "roster"
      ? RANK_LETTERS.map((r) => [`Show rank ${r}`, tab.ranks.has(r), (on) => { on ? tab.ranks.add(r) : tab.ranks.delete(r); }])
      : [["Unlocked only", tab.onlyOwned, (on) => { tab.onlyOwned = on; }]];
    dialog("FILTERS", options.map(([text, on, apply]) => h("label", { class: "chk" }, h("input", { type: "checkbox", checked: on ? "" : null, onChange: (event) => { apply(event.target.checked); paint(); } }), h("span", {}, text))),
      (close) => [h("button", { class: "btn", onClick: close }, "Close")], { cls: "left" });
  }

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

  function paint() {
    const text = tab.text;
    let nodes;
    list.className = `plist ${tab.key}`;
    if (tab.key === "roster") {
      nodes = ownedChars.filter((c) => reportOf(c.uuid) && tab.ranks.has(reportOf(c.uuid).rank) && (!text || q(charName(c)).includes(text))).map(rosterRow);
      if (!nodes.length) nodes = [h("p", { class: "hint pempty" }, ownedChars.length ? "No units match." : "No units yet.")];
    } else if (tab.key === "characters") {
      nodes = [h("div", { class: "grid pgrid" }, state.roster.filter((c) => (!tab.onlyOwned || profile.units[c.uuid]) && (!text || q(charName(c)).includes(text))).map((c) =>
        h("div", { class: `cell${profile.units[c.uuid] ? "" : " locked"}`, role: "button", "data-uuid": c.uuid }, unitIcon(c))))];
    } else {
      nodes = [h("div", { class: "grid pgrid" }, state.weapons.filter((w) => (!tab.onlyOwned || profile.gear[w.uuid]) && (!text || q(w.name).includes(text))).map((w) =>
        h("div", { class: `cell${profile.gear[w.uuid] ? "" : " locked"}`, role: "button", "data-uuid": w.uuid }, gearIcon("weapon", w.uuid, w.name))))];
    }
    list.replaceChildren(...nodes);
    filterBtn.textContent = `Filter(s): ${activeFilters()}`;
    box.view.scrollTop = 0;
    fitMarquees(list);
  }
  attachTooltips(list, (uuid) => {
    const c = state.byUuid.get(uuid);
    if (c) {
      const u = profile.units[uuid];
      return { title: c.prefix || c.name, titleColor: charColor(c), sub: c.name, lines: u ? [`Dupes: x${u.dupes}`, ...(hasPotential(data, String(uuid)) ? [`Potential: x${u.potential}`] : [])] : ["Not unlocked"] };
    }
    const w = state.weaponByUuid.get(uuid);
    if (!w) return null;
    const g = profile.gear[uuid];
    return { title: w.type, titleColor: WEAPON_COLOR, sub: w.base || w.name, lines: g ? [`Ascension: x${g.stage}`, `Amplified: x${g.amp}`] : ["Not unlocked"] };
  });

  const tabs = h("div", { class: "ptabhost" });
  const drawTabs = () => tabs.replaceChildren(tabBar([["roster", "ROSTER"], ["characters", "CHARACTERS"], ["weapons", "WEAPONS"]], tab.key, (key) => { tab.key = key; drawTabs(); paint(); }));
  drawTabs();

  // ---- carnet de la cuenta
  const top = mine
    ? h("button", { class: "asearch", onClick: () => openAccountSearch((p) => { state.names.set(String(p.userId), p.username); go("profile", { userId: p.userId }); }) }, icon("search"), marquee("SEARCH"))
    : h("button", { class: "asearch", onClick: () => go("profile") }, marquee("CLOSE THIS PROFILE"));
  const share = h("button", { class: "abtn share", onClick: async () => toast(await copyText(`https://discord.com/activities/${ACTIVITY_ID}?referrer_id=${id}`) ? "Profile link copied" : "Couldn't copy the link") }, icon("share"), marquee("Share profile"));
  const open = h("button", { class: "abtn open", onClick: () => openLink(`https://discord.com/users/${id}`) }, icon("person_search"), marquee("Open profile"));
  const idCard = h("div", { class: "idcard" },
    avatarFor(id, mine),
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
    h("button", { class: "btn back pback", onClick: () => go("home"), title: "Back" }, "←"),
    card,
    h("section", { class: "gpanel" }, tabs, h("div", { class: "pfbar" }, input, filterBtn), box)));
  paint();
}

// ---------------------------------------------------------------- editar perfil
const clone = (value) => JSON.parse(JSON.stringify(value));

export async function profileEditScreen(app) {
  const original = await loadProfile(undefined, false);
  const units = clone(original.units), gear = clone(original.gear), saves = clone(original.save);
  const snapshot = () => [packUnits(units), packGear(gear), packSave(saves)];
  const saved = snapshot().join("|");
  const dirty = () => snapshot().join("|") !== saved;
  const data = state.calc;
  const view = { key: "characters", text: "" };

  const message = h("span", { class: "hint" });
  const counter = h("span", { class: "hint" });
  const save = h("button", { class: "savebtn" }, icon("check_circle"), marquee("SAVE CHANGES"));
  const sync = () => {
    save.disabled = !dirty();
    save.classList.toggle("pulse", dirty());              // parpadea mientras haya cambios sin guardar
    counter.textContent = view.key === "characters" ? `${Object.keys(units).length} / ${state.roster.length} claimed` : `${Object.keys(gear).length} / ${state.weapons.length} claimed`;
  };

  const claimBtn = (text, onClick) => h("button", { class: "abtn claim", onClick }, marquee(text));
  const cancelBtn = (title, onClick) => h("button", { class: "xbtn", title, "aria-label": title, onClick }, icon("close"));

  function characterRow(char) {
    const cid = String(char.uuid);
    const row = h("div", { class: "erow", "data-name": q(charName(char)) });
    const draw = () => {
      const u = units[cid];
      row.classList.toggle("locked", !u);
      const info = [marquee(h("small", { style: charColor(char) ? `color:${charColor(char)}` : null }, char.prefix), " ", h("strong", {}, char.name))];
      if (!u) info.push(claimBtn("Claim character", () => { units[cid] = { dupes: 0, potential: 0 }; draw(); sync(); }));
      else {
        info.push(h("div", { class: "etop" }, cancelBtn("Remove this character", () => { delete units[cid]; delete saves[cid]; draw(); sync(); })),
          slider({ label: "Ascension", min: 0, max: MAX_DUPES, value: u.dupes, onChange: (v) => { u.dupes = v; sync(); } }),
          hasPotential(data, cid) ? slider({ label: "Potential", min: 0, max: MAX_POTENTIAL, value: u.potential, onChange: (v) => { u.potential = v; sync(); } }) : null,
          h("button", { class: "abtn build", onClick: () => buildEditor(char) }, marquee("Build character")));
      }
      row.replaceChildren(h("div", { class: "cell" }, unitIcon(char)), h("div", { class: "einfo" }, ...info));
      fitMarquees(row);
    };
    draw();
    return row;
  }

  function weaponRow(w) {
    const wid = String(w.uuid);
    const row = h("div", { class: "erow", "data-name": q(w.name) });
    const draw = () => {
      const g = gear[wid];
      row.classList.toggle("locked", !g);
      const info = [marquee(h("small", { style: `color:${WEAPON_COLOR}` }, w.type), " ", h("strong", {}, w.base || w.name))];
      if (!g) info.push(claimBtn("Claim weapon", () => { gear[wid] = { level: 1, stage: 0, amp: 0, dupes: 0 }; draw(); sync(); }));
      else {
        info.push(h("div", { class: "etop" }, cancelBtn("Remove this weapon", () => { delete gear[wid]; for (const b of Object.values(saves)) if (String(b.weapon) === wid) b.weapon = 0; draw(); sync(); })),
          slider({ label: "Level", min: 0, max: 100, value: g.level, onChange: (v) => { g.level = v; sync(); } }),
          slider({ label: "Ascension", min: 0, max: 4, value: g.stage, onChange: (v) => { g.stage = v; sync(); } }),
          slider({ label: "Amplify", min: 0, max: 100, value: g.amp, onChange: (v) => { g.amp = v; sync(); } }));
      }
      row.replaceChildren(h("div", { class: "cell" }, gearIcon("weapon", w.uuid, w.name)), h("div", { class: "einfo" }, ...info));
      fitMarquees(row);
    };
    draw();
    return row;
  }

  const rows = { characters: null, weapons: null };
  const list = h("div", { class: "elist" });
  const box = scrollbox(list, "fill");
  function paint() {
    rows.characters ??= state.roster.map(characterRow);
    rows.weapons ??= state.weapons.map(weaponRow);
    const text = view.text;
    for (const row of [...rows.characters, ...rows.weapons]) row.hidden = true;
    const shown = rows[view.key];
    for (const row of shown) row.hidden = Boolean(text) && !row.dataset.name.includes(text);
    list.replaceChildren(...shown);
    box.view.scrollTop = 0;
    fitMarquees(list);
    sync();
  }
  const tabs = h("div", { class: "ptabhost" });
  const drawTabs = () => tabs.replaceChildren(tabBar([["characters", "Characters"], ["weapons", "Weapons"]], view.key, (key) => { view.key = key; drawTabs(); paint(); }));
  drawTabs();
  const input = h("input", { type: "search", class: "psearch", placeholder: "Search", onInput: (event) => { view.text = q(event.target.value); paint(); } });

  // ---- Build character: arma + 3 grupos de uniparts con sus stats (y la diferencia entre grupos)
  function buildEditor(char) {
    const cid = String(char.uuid);
    saves[cid] ??= emptyBuild();
    const build = saves[cid];
    const body = h("div", { class: "bedit" });
    const compare = [1, 0, 0];                              // con que grupo se compara cada uno
    const draw = () => {
      const profileNow = { units, gear, save: saves };
      const weapon = equippedWeapon(profileNow, build);
      const stats = build.groups.map((g) => (g.series ? compute(data, cid, units[cid], weapon, g) : null));
      const options = compatibleWeapons(data, profileNow, cid);
      const wsel = h("select", { class: "sel wsel", "aria-label": "Weapon", onChange: (event) => { build.weapon = Number(event.target.value) || 0; sync(); draw(); } },
        h("option", { value: "0" }, options.length ? "- No weapon -" : "- No compatible weapon claimed -"),
        options.map((wid) => h("option", { value: wid, selected: String(build.weapon) === wid ? "" : null }, weaponName(wid))));
      const nodes = [h("div", { class: "bwep" }, build.weapon ? gearIcon("weapon", build.weapon, weaponName(build.weapon)) : h("span", { class: "fallback" }, "-"),
        h("div", {}, h("small", {}, "Weapon"), wsel)), h("hr", {})];
      build.groups.forEach((group, g) => {
        const mat = group.series ? data.series[group.series] : null;
        const ssel = h("select", { class: "sel", "aria-label": `Unipart ${g + 1} material`, onChange: (event) => {
          group.series = Number(event.target.value) || 0;
          if (!group.series) group.pieces = [null, null, null];
          sync(); draw();
        } }, h("option", { value: "0" }, "- Empty -"),
        Object.keys(data.series).map((sid) => h("option", { value: sid, selected: String(group.series) === sid ? "" : null }, seriesLabel(sid))));
        const pieces = SLOTS.map((slot, i) => {
          const piece = group.pieces[i];
          const sel = h("select", { class: "sel piece", "aria-label": `${SLOT_NAMES[slot]}`, disabled: group.series ? null : "", onChange: (event) => {
            const v = event.target.value;
            group.pieces[i] = v ? (([def, rarity, vi]) => ({ def: Number(def), rarity: Number(rarity), vi: Number(vi) }))(v.split(".")) : null;
            sync(); draw();
          } }, h("option", { value: "" }, `${SLOT_NAMES[slot]}: -`),
          [5, 4, 3].map((stars) => h("optgroup", { label: `${stars} STARS` }, pieceOptions(data, slot).filter((o) => o.rarity === stars).map((o) => h("option", {
            value: `${o.def}.${o.rarity}.${o.vi}`, selected: piece && String(piece.def) === String(o.def) && piece.rarity === o.rarity && piece.vi === o.vi ? "" : null }, `${SLOT_NAMES[slot]}: ${pieceLabel(data, o)}`)))));
          return sel;
        });
        const against = compare[g] !== g && stats[compare[g]] ? stats[compare[g]] : null;
        const cmp = h("select", { class: "sel cmp", "aria-label": "Compare with", onChange: (event) => { compare[g] = Number(event.target.value); draw(); } },
          Array.from({ length: GROUPS }, (_, k) => h("option", { value: k, selected: compare[g] === k ? "" : null }, k === g ? "No comparison" : `Compare with Unipart ${k + 1}`)));
        nodes.push(h("div", { class: "bgroup" }, mat ? gearIcon("unipart", mat.m, "U") : h("span", { class: "fallback" }, "-"),
          h("div", {}, h("b", {}, `Unipart ${g + 1}`), ssel)),
        h("div", { class: "bpieces edit" }, pieces),
        ...(stats[g] ? [statsPanel(stats[g], against), cmp] : [h("p", { class: "hint" }, "Pick a material to see the stats.")]), h("hr", {}));
      });
      body.replaceChildren(...nodes);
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

  mount(app, h("div", { class: "screen" },
    header(() => go("profile"), "EDIT PROFILE", userChip(state.user)),
    h("div", { class: "bar savebar" }, save, counter, message),
    h("div", { class: "pfbar" }, input), tabs, box));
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
        state.ownedBy.delete(String(state.user.id));
        state.meta.delete(String(state.user.id));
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
