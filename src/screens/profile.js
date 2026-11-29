import { MAX_DUPES, pack } from "../../shared/profileCodec.js";
import { saveProfile } from "../api.js";
import { h, mount } from "../dom.js";
import { openAccountSearch } from "../accountSearch.js";
import { icon } from "../icons.js";
import { stopAllLoading, withLoading } from "../loading.js";
import { errorScreen } from "./error.js";
import { charColor, go, loadOwned, state, unitInfo } from "../state.js";
import { attachTooltips, fitMarquees, header, marquee, scrollbox, unitIcon, userChip } from "../ui.js";
import { avatarUrl } from "../user.js";

const plural = (n) => `${n} dupe${n === 1 ? "" : "s"}`;

// ---------------------------------------------------------------- ver perfil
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

/** ``opts.userId``: perfil de otro jugador (sin esto, el tuyo). */
export async function profileScreen(app, opts = {}) {
  const id = String(opts.userId ?? state.user.id);
  const mine = id === String(state.user.id);
  mount(app, h("div", { class: "screen prof" }));
  let owned;
  try {
    owned = await withLoading(loadOwned(id, true));
  } catch (err) {
    stopAllLoading();
    return errorScreen(app, err, mine ? "Couldn't load your profile." : `Couldn't load the profile of ${state.names.get(id) || id}.`);
  }
  const name = mine ? state.user.username : state.names.get(id) || id;
  const changed = (state.meta.get(id) || {}).updatedAt || 0;

  // ---- cuadricula (orden alfabetico: viene ordenado desde main.js)
  const grid = h("div", { class: "grid pgrid" }, state.roster.map((char) => h("div", {
    class: `cell${owned[char.uuid] === undefined ? " locked" : ""}`, role: "button", "data-uuid": char.uuid,
    "data-name": `${char.prefix} ${char.name}`.toLowerCase() }, unitIcon(char))));
  attachTooltips(grid, (uuid) => unitInfo(state.byUuid.get(uuid), owned));
  const box = scrollbox(grid, "fill");
  const filter = h("input", { type: "search", placeholder: "Filter by name", onInput: (event) => {
    const q = event.target.value.trim().toLowerCase();
    for (const cell of grid.children) cell.hidden = Boolean(q) && !cell.dataset.name.includes(q);
    box.view.scrollTop = 0;
  } });

  // ---- tarjeta de la cuenta (con el aspecto de una tarjeta de Discord)
  const top = mine
    ? h("button", { class: "asearch", onClick: () => openAccountSearch((p) => { state.names.set(String(p.userId), p.username); go("profile", { userId: p.userId }); }) }, icon("search"), marquee("SEARCH"))
    : h("button", { class: "asearch", onClick: () => go("profile") }, marquee("CLOSE THIS PROFILE"));
  const card = h("section", { class: "acct", "aria-label": "Account" },
    top, h("hr", {}),
    avatarFor(id, mine),
    h("div", { class: "aname" }, `@${name}`),
    h("div", { class: "awhen" }, icon("manage_history"), h("span", {}, `Last change made ${timeAgo(changed)}`)),
    h("div", { class: "abtns" },
      h("button", { class: "abtn use", onClick: () => go("squad", { mode: "profile", accountId: id }) }, icon("tactic"), marquee("USE THIS ROSTER")),
      mine && h("button", { class: "abtn edit", onClick: () => go("profileEdit") }, icon("dashboard_customize"), marquee("EDIT UNITS"))));

  mount(app, h("div", { class: "screen prof" },
    h("button", { class: "btn back pback", onClick: () => go("home"), title: "Back" }, "←"),
    card,
    h("section", { class: "gpanel" }, filter, box)));
  fitMarquees(app);
}

// ---------------------------------------------------------------- editar perfil
export async function profileEditScreen(app) {
  const original = await loadOwned();
  const owned = { ...original };
  const savedText = pack(original);
  const dirty = () => pack(owned) !== savedText;

  const message = h("span", { class: "hint" });
  const counter = h("span", { class: "hint" });
  const save = h("button", { class: "btn green savebtn" }, icon("check_circle"), marquee("SAVE CHANGES"));
  const sync = () => {
    save.disabled = !dirty();
    save.classList.toggle("pulse", dirty());              // parpadea mientras haya cambios sin guardar
    counter.textContent = `${Object.keys(owned).length} / ${state.roster.length} unlocked`;
  };

  const rows = state.roster.map((char) => {
    const controls = h("div", { class: "ctl" });
    const paint = () => {
      const dupes = owned[char.uuid];
      const has = dupes !== undefined;
      row.classList.toggle("locked", !has);
      controls.replaceChildren(
        h("button", { class: `own${has ? " on" : ""}`, onClick: () => {
          if (has) delete owned[char.uuid]; else owned[char.uuid] = 0;
          paint();
          sync();
        } }, has ? [icon("lock_open"), " Unlocked"] : "+ Add"),
        ...Array.from({ length: MAX_DUPES }, (_, i) => h("button", {
          class: `star${has && dupes > i ? " on" : ""}`, disabled: !has, title: plural(i + 1), "aria-label": plural(i + 1),
          onClick: () => {
            owned[char.uuid] = dupes === i + 1 ? i : i + 1;      // tocar la ultima estrella encendida la apaga
            paint();
            sync();
          },
        }, icon(has && dupes > i ? "stars" : "star"))));
    };
    const row = h("div", { class: "row", "data-name": `${char.prefix} ${char.name}`.toLowerCase() },
      h("div", { class: "cell" }, unitIcon(char)),
      h("div", { class: "info" },
        marquee(h("small", { style: charColor(char) ? `color:${charColor(char)}` : null }, char.prefix), " ", h("strong", {}, char.name)),
        controls));
    paint();
    return row;
  });

  const list = h("div", { class: "list" }, rows);
  const box = scrollbox(list, "fill");
  const filter = h("input", { type: "search", placeholder: "Filter by name", onInput: (event) => {
    const q = event.target.value.trim().toLowerCase();
    for (const row of rows) row.hidden = Boolean(q) && !row.dataset.name.includes(q);
    box.view.scrollTop = 0;
    fitMarquees(list);
  } });

  save.addEventListener("click", async () => {
    save.disabled = true;
    message.textContent = "Saving…";
    try {
      await saveProfile(pack(owned));
      state.ownedBy.set(String(state.user.id), { ...owned });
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
    filter, box));
  sync();
  fitMarquees(list);
}
