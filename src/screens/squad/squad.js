import { CodeError, MAX_DESCRIPTION, MAX_NEWLINES, countNewlines, decode } from "../../../shared/squadCodec.js";
import { uploadShareImage } from "../../core/api.js";
import { openAccountSearch } from "../../ui/accountSearch.js";
import { sdk } from "../../core/discord.js";
import { enableDrag } from "./drag.js";
import { h, mount } from "../../ui/dom.js";
import { icon } from "../../ui/icons.js";
import { stopAllLoading, withLoading } from "../../ui/loading.js";
import { errorScreen } from "../error/error.js";
import { squadImage } from "./shareImage.js";
import { charName, go, loadOwned, state, unitInfo } from "../../core/state.js";
import { prefGet, prefSet } from "../../core/prefs.js";
import * as S from "./squadState.js";
import { attachTooltips, copyText, dialog, fitMarquees, header, hideTip, marquee, scrollbox, toast, unitIcon } from "../../ui/ui.js";

const MAX_UPLOAD_BYTES = 3_400_000;                 // lo que acepta /api/share (el limite de Vercel es 4,5 MB)

/** Fila de pestañas (la activa se funde con el panel). ``items`` = [[id, texto, icono?], ...]. */
function tabBar(items, onPick, cls = "") {
  const labels = new Map();
  const buttons = new Map(items.map(([id, text, ico]) => {
    const label = marquee(text);
    label.classList.add("lbl");
    labels.set(id, label.firstElementChild);
    return [id, h("button", { class: "ptab", onClick: () => onPick(id) }, ico && icon(ico), label)];
  }));
  return {
    el: h("div", { class: `ptabs ${cls}`.trim() }, ...buttons.values()),
    set(active) { buttons.forEach((b, id) => b.classList.toggle("on", id === active)); },
    label(id, text) { labels.get(id).textContent = text; fitMarquees(buttons.get(id)); },
  };
}

/** Boton grande con el icono encima del texto. */
const bigButton = (cls, ico, text, onClick) => h("button", { class: `big ${cls}`, onClick }, icon(ico), marquee(text));

/** Editor de builds. ``opts.mode === "profile"`` abre con el roster de una cuenta (``opts.accountId``; por defecto la tuya):
 *  las unidades de la build que esa cuenta no tiene se quitan. */
export async function squadScreen(app, opts = {}) {
  let draft = state.draft;
  if (opts.mode === "profile") draft = { ...draft, mode: "profile", accountId: String(opts.accountId ?? state.user.id) };
  let owned = null;                              // { uuid: dupes } de la cuenta de referencia (modo "profile")
  let pane = "roster";                           // pestaña del panel principal
  if (!opts.preview && opts.mode !== "profile") {
    const savedPane = prefGet("squad.pane", "roster");
    if (["roster", "note", "share"].includes(savedPane)) pane = savedPane;
    const savedMode = prefGet("squad.mode", "");
    if ((savedMode === "all" || savedMode === "profile") && draft.mode === "all" && !draft.accountId) {
      draft = { ...draft, mode: savedMode, accountId: savedMode === "profile" ? String(state.user.id) : null };
    }
  }

  const commit = (next) => { draft = next; state.draft = next; };
  commit(draft);

  /** Carga el roster de la cuenta de referencia (con pantalla de carga). ``prune``: quita de la build lo que esa cuenta no tiene. */
  async function loadPool({ prune = true } = {}) {
    owned = null;
    if (draft.mode !== "profile") return;
    try {
      owned = await withLoading(loadOwned(draft.accountId));
    } catch (err) {
      stopAllLoading();
      errorScreen(app, err, `Couldn't load the profile used for this build (${state.names.get(String(draft.accountId)) || draft.accountId}).`);
      return false;                                // la pantalla de error ya ocupa la app: no seguir dibujando el builder
    }
    if (!prune) return;
    const { draft: kept, removed } = S.keepOnly(draft, new Set(Object.keys(owned).map(Number)));
    if (kept !== draft) commit(kept);
    if (removed) toast(`${removed} unit${removed === 1 ? "" : "s"} removed: not in that roster`);
  }
  if ((await loadPool({ prune: opts.mode === "profile" })) === false) return;

  const pool = () => (draft.mode === "profile" && owned ? state.roster.filter((c) => owned[c.uuid] !== undefined) : state.roster);
  const charOf = (uuid) => state.byUuid.get(uuid);
  const code = () => S.toCode(draft, state.user.id);

  // ---------------------------------------------------------------- panel de la grilla
  const countTabs = tabBar([["4", "X4 UNITS"], ["8", "X8 UNITS"], ["16", "X16 UNITS"]], (n) => { commit(S.setCount(draft, Number(n))); paint(); });
  const slotsBox = h("div", { class: "slots" });
  const resetBtn = h("button", { class: "mini reset", title: "Clear all slots", onClick: () => { commit(S.clearAll(draft)); paint(); } });
  const gridPanel = h("section", { class: "panel gridpanel" }, countTabs.el,
    h("div", { class: "pbody" }, slotsBox, h("div", { class: "pfoot" }, resetBtn)));

  // ---------------------------------------------------------------- panel principal
  const mainTabs = tabBar([["roster", "ROSTER", "apps"], ["note", "NOTE", "notes"], ["share", "SHARE / IMPORT", "share"]], (id) => { pane = id; prefSet("squad.pane", id); paintPane(); });

  // -- roster
  const modeTabs = tabBar([["all", "FULL ROSTER"], ["profile", "MY ROSTER"], ["search", "SEARCH"]], (id) => {
    if (id === "search") return openSearch();
    switchMode(id);
  }, "sub");
  const filter = h("input", { type: "search", placeholder: "Filter by name", value: String(prefGet("squad.filter", "") || ""), onInput: () => { prefSet("squad.filter", filter.value); applyFilter(); } });
  const grid = h("div", { class: "grid" });
  const rosterBox = scrollbox(grid, "fill");
  const rosterPane = h("div", { class: "pane roster" }, modeTabs.el, filter, rosterBox);

  // -- nota
  const noteBox = h("textarea", { class: "note", maxlength: String(MAX_DESCRIPTION), placeholder: "Write a note!" });
  const noteCount = h("span", { class: "limit" });
  const notePane = h("div", { class: "pane note" }, h("div", { class: "notewrap" }, noteBox, noteCount));

  // -- compartir / importar
  const codeBtn = bigButton("yellow", "qr_code_scanner", "COPY SQUADCODE TO CLIPBOARD", () => copy(code(), "Squadcode copied ✔"));
  const cmdBtn = bigButton("green", "terminal_add", "COPY \"/squad\" COMMAND", () => copy(`/squad squadcode:${code()} private:`, "Command copied ✔"));
  // Compartir la imagen abre el dialogo de Discord, que en el movil no esta disponible: alli el boton no se muestra.
  const imgBtn = document.documentElement.dataset.platform === "mobile" ? null : bigButton("sky", "document_share", "SHARE SQUAD IMAGE", () => shareImage());
  const importInput = h("input", { class: "code", type: "text", placeholder: "Paste a squadcode…", spellcheck: "false", autocomplete: "off",
    onKeydown: (e) => { if (e.key === "Enter") importCode(); } });
  const importBtn = h("button", { class: "btn orange", onClick: () => importCode() }, "IMPORT");
  const hintShare = h("p", { class: "hint" });
  const sharePane = h("div", { class: "pane share" },
    h("div", { class: "bigs" }, codeBtn, cmdBtn, imgBtn), hintShare,
    h("div", { class: "importrow" }, importInput, importBtn));

  const panes = { roster: rosterPane, note: notePane, share: sharePane };
  const mainPanel = h("section", { class: "panel mainpanel" }, mainTabs.el, h("div", { class: "pbody" }, rosterPane, notePane, sharePane));

  // -- modo vista previa: la imagen que se genera con la build; el boton de la cabecera vuelve al editor
  const previewBtn = h("button", { class: "abtn previewbtn", onClick: () => togglePreview() }, marquee("PREVIEW MODE"));
  const previewImg = h("img", { class: "previewimg", alt: "Build preview", draggable: "false" });
  const previewHint = h("p", { class: "hint" });
  const previewPane = h("section", { class: "previewpane", hidden: true }, previewHint, previewImg);
  let previewing = false, previewUrl = "", previewRun = 0;

  /** Entra o sale del modo vista previa (``on`` fuerza el estado). */
  async function togglePreview(on = !previewing) {
    previewing = on;
    body.hidden = on;
    previewPane.hidden = !on;
    previewBtn.firstElementChild.firstElementChild.textContent = on ? "EDIT MODE" : "PREVIEW MODE";
    fitMarquees(previewBtn);
    if (!on) { previewRun++; return; }
    const run = ++previewRun;
    previewImg.hidden = true;
    previewHint.hidden = false;
    previewHint.textContent = "Making the image…";
    const blob = await buildImage(2);
    if (run !== previewRun || !previewing) return;          // se salio del modo mientras se dibujaba
    if (!blob) { previewHint.textContent = "Couldn't make the image."; return; }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(blob);
    previewImg.src = previewUrl;
    previewImg.hidden = false;
    previewHint.hidden = true;
  }

  // ---------------------------------------------------------------- pintado
  function paintSlots() {
    slotsBox.className = `slots n${draft.count}`;
    slotsBox.replaceChildren(...S.visibleSlots(draft).map((uuid, i) => h("button", {
      class: `slot${uuid ? " filled" : ""}`, "data-slot": String(i), "aria-label": `Slot ${i + 1}`,
    }, uuid ? unitIcon(charOf(uuid) || { uuid, name: "?" }) : h("span", { class: "num" }, String(i + 1)))));
  }

  function paintRoster() {
    grid.replaceChildren(...pool().map((char) => h("div", { class: "cell pick", role: "button", "data-uuid": char.uuid, "data-name": charName(char).toLowerCase() },
      unitIcon(char), h("span", { class: "badge" }))));
    if (!pool().length) grid.replaceChildren(h("p", { class: "hint empty" }, "This profile has no unlocked characters yet."));
    applyFilter();
    paintUsed();
  }

  function paintUsed() {
    const where = new Map();
    S.visibleSlots(draft).forEach((uuid, i) => { if (uuid) where.set(uuid, i + 1); });
    for (const cell of grid.querySelectorAll("[data-uuid]")) {
      const n = where.get(Number(cell.dataset.uuid));
      cell.classList.toggle("used", Boolean(n));
      cell.lastElementChild.textContent = n || "";
    }
  }

  function applyFilter() {
    const q = filter.value.trim().toLowerCase();
    for (const cell of grid.querySelectorAll("[data-uuid]")) cell.hidden = Boolean(q) && !cell.dataset.name.includes(q);
    rosterBox.view.scrollTop = 0;
  }

  function paintNote() {
    noteCount.textContent = `character limit: ${MAX_DESCRIPTION - Array.from(draft.description).length}`;
    noteCount.title = `${countNewlines(draft.description)}/${MAX_NEWLINES} line breaks`;
  }

  function paintShare() {
    const value = code();
    codeBtn.disabled = cmdBtn.disabled = !value;
    if (imgBtn) imgBtn.disabled = !value;
    hintShare.textContent = value ? "" : `Fill all ${draft.count} slots to share this build.`;
  }

  const viewingOther = () => draft.mode === "profile" && draft.accountId && String(draft.accountId) !== String(state.user.id);

  function paintTabs() {
    const other = viewingOther();
    const name = other ? state.names.get(String(draft.accountId)) : null;
    modeTabs.label("search", other ? (name ? `@${name}` : "SHARED") : "SEARCH");
    modeTabs.set(other ? "search" : draft.mode);
    queueMicrotask(() => rosterBox.update?.());
    countTabs.set(String(draft.count));
    mainTabs.set(pane);
  }

  function paintPane() {
    for (const [id, el] of Object.entries(panes)) el.hidden = id !== pane;
    mainTabs.set(pane);
    if (pane === "roster") rosterBox.update?.();
  }

  function paint() {
    paintTabs();
    paintSlots();
    paintUsed();
    resetBtn.textContent = `Reset ${S.filledCount(draft)}/${draft.count}`;
    paintShare();
  }

  // ---------------------------------------------------------------- acciones
  async function switchMode(mode) {
    prefSet("squad.mode", mode);
    const account = mode === "profile" ? String(state.user.id) : null;
    if (draft.mode === mode && (draft.accountId ? String(draft.accountId) : null) === account) return paint();
    commit({ ...draft, mode, accountId: account });
    if ((await loadPool()) === false) return;
    paintRoster();
    paint();
  }

  /** La pestaña SEARCH abre el dialogo de busqueda; la lista no cambia hasta elegir a alguien. */
  function openSearch() {
    openAccountSearch((p) => openAccount(p.userId, p.username));
    paintTabs();                                   // la pestaña vuelve a marcar el modo actual
  }

  /** Elegir un jugador de los resultados: su roster pasa a ser la lista (modo "profile" de otra cuenta). */
  async function openAccount(userId, username) {
    state.names.set(String(userId), username);
    commit({ ...draft, mode: "profile", accountId: String(userId) });
    if ((await loadPool()) === false) return;
    paintRoster();
    paint();
  }

  /** Tocar un personaje de la lista: si ya esta puesto se quita; si no, va al primer hueco libre. */
  function tapUnit(uuid) {
    const at = S.visibleSlots(draft).indexOf(uuid);
    if (at >= 0) commit(S.clearSlot(draft, at));
    else {
      const next = S.addFirst(draft, uuid);
      if (!next) return toast("All slots are full: drag a unit onto a slot to replace it");
      commit(next);
    }
    paint();
  }

  async function copy(text, done) {
    if (!text) return;
    if (await copyText(text)) return toast(done);
    const area = h("textarea", { class: "note", readonly: true, spellcheck: "false" });
    area.value = text;
    dialog("Copy this text", [h("p", { class: "hint" }, "Your browser blocked the clipboard: select it and copy it by hand."), area],
      (close) => [h("button", { class: "btn", onClick: close }, "Close")]);
    area.focus(); area.select();
  }

  // Imagen de la build: la misma disposicion que dibuja el bot (ver shareImage.js).
  function buildImage(scale = 2) {
    const account = draft.mode === "profile" && draft.accountId ? String(draft.accountId) : null;
    let title = `BUILD MADE BY @${state.user.username}`;
    if (account) title += ` - @${state.names.get(account) || account} ACCOUNT`;
    return squadImage({ slots: S.visibleSlots(draft), title, description: draft.description.trim(), byUuid: state.byUuid, scale });
  }

  /** Comparte la imagen como lo hace Wordle: dialogo de Discord donde eliges el canal; el mensaje lo envia el propio usuario. */
  async function shareImage() {
    if (!code()) return;
    toast("Making the image…");
    let blob = await buildImage(2);
    for (const scale of [1.5, 1]) {                      // si pesa demasiado para subirla, se hace mas pequeña
      if (!blob || blob.size <= MAX_UPLOAD_BYTES) break;
      blob = await buildImage(scale);
    }
    if (!blob) return toast("Couldn't make the image");
    try {
      const mediaUrl = await uploadShareImage(blob);
      await sdk.commands.openShareMomentDialog({ mediaUrl });
    } catch (err) {
      console.warn("Share Moment no disponible:", err);
      try {                                              // si Discord no lo permite, al menos se copia la imagen
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        toast("Couldn't open Discord's share window: image copied instead ✔");
      } catch {
        toast(`Couldn't share the image: ${err.message || "unknown error"}`);
      }
    }
  }

  function importProblem(message) {
    dialog("Couldn't import the build", [h("p", {}, message)], (close) => [h("button", { class: "btn", onClick: close }, "OK")]);
  }

  async function importCode() {
    const text = importInput.value.trim();
    if (!text) return importProblem("Paste a squadcode first.");
    let next;
    try {
      next = S.fromDecoded(decode(text));
    } catch (err) {
      return importProblem(err instanceof CodeError ? err.message : "That doesn't look like a valid squadcode.");
    }
    commit(next);
    noteBox.value = next.description;
    importInput.value = "";
    if ((await loadPool({ prune: false })) === false) return;
    paintRoster();
    paintNote();
    paint();
    paintPane();
    toast("Build imported ✔");
    togglePreview(true);                             // la build ya esta cargada: se enseña su imagen
  }

  // ---------------------------------------------------------------- eventos
  grid.addEventListener("click", (event) => {
    const cell = event.target.closest("[data-uuid]");
    if (cell) tapUnit(Number(cell.dataset.uuid));
  });
  slotsBox.addEventListener("click", (event) => {
    const slot = event.target.closest(".slot.filled");
    if (!slot) return;
    commit(S.clearSlot(draft, Number(slot.dataset.slot)));
    paint();
  });
  attachTooltips(grid, (uuid) => unitInfo(charOf(uuid), null), { touch: false });
  noteBox.addEventListener("input", () => {
    const clamped = S.clampDescription(noteBox.value);
    if (clamped !== noteBox.value) noteBox.value = clamped;
    commit({ ...draft, description: clamped });
    paintNote();
    paintShare();
  });

  // ---------------------------------------------------------------- montaje
  const body = h("div", { class: "squad-body" }, gridPanel, mainPanel);
  mount(app, h("div", { class: "screen squad" }, header(() => go("home"), "SQUAD", previewBtn), body, previewPane));

  enableDrag({
    root: body,
    source: (el) => {
      const slot = el.closest(".slot.filled");
      if (slot) return { from: "slot", index: Number(slot.dataset.slot), uuid: S.visibleSlots(draft)[Number(slot.dataset.slot)] };
      const cell = el.closest("[data-uuid]");
      return cell ? { from: "list", uuid: Number(cell.dataset.uuid) } : null;
    },
    target: (el, payload) => {
      const slot = el.closest(".slot");
      if (slot) return { el: slot, kind: "slot", index: Number(slot.dataset.slot) };
      if (payload.from === "slot" && el.closest(".mainpanel")) return { el: mainPanel, kind: "remove" };
      return null;
    },
    onDrop: (payload, t) => {
      commit(t.kind === "slot" ? S.placeAt(draft, t.index, payload.uuid) : S.clearSlot(draft, payload.index));
      paint();
    },
    ghost: (payload) => h("div", { class: "ghost-icon" }, unitIcon(charOf(payload.uuid) || { uuid: payload.uuid, name: "?" })),
    onStart: hideTip,
  });

  noteBox.value = draft.description;
  paintRoster();
  paintNote();
  paint();
  paintPane();
  if (opts.preview) togglePreview(true);
}
