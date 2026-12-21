import { unzlibSync, zlibSync } from "fflate";
import { configureZlib, decode } from "../shared/squadCodec.js";
import { getRoster, setToken, trackTool } from "./core/api.js";
import { fetchUniparts, fetchWeapons, fetchPublicJson } from "./core/remote.js";
import { applyCharacterRules } from "../shared/stats.js";
import { login, sdk } from "./core/discord.js";
import { autoFitButtons } from "./ui/btnfit.js";
import { h, mount } from "./ui/dom.js";
import { loadTips, startLoading, stopAllLoading } from "./ui/loading.js";
import { watchCompactMode } from "./ui/compact.js";
import { calendarScreen } from "./screens/calendar/calendar.js";
import { errorScreen } from "./screens/error/error.js";
import { homeScreen } from "./screens/home/home.js";
import { profileEditScreen, profileScreen } from "./screens/profile/profile.js";
import { squadScreen } from "./screens/squad/squad.js";
import { loadPrefixColors, routes, sortRoster, state } from "./core/state.js";
import * as S from "./screens/squad/squadState.js";
import { toast } from "./ui/ui.js";
import { startLastWatch } from "./core/lastWatch.js";
import "./styles/styles.css";

configureZlib({ deflate: (b) => zlibSync(b, { level: 9 }), inflate: (b) => unzlibSync(b) });

// Discord (movil) dibuja su propia barra (canal + Leave) encima de la Activity: hay que dejar margen arriba.
const platform = new URLSearchParams(location.search).get("platform") || "desktop";
document.documentElement.dataset.platform = platform;

const app = document.getElementById("app");
routes.home = () => homeScreen(app);
routes.profile = (opts) => { trackTool("profile"); return profileScreen(app, opts); };
routes.profileEdit = () => { trackTool("profile"); return profileEditScreen(app); };
routes.calendar = () => { trackTool("calendar"); return calendarScreen(app); };
routes.squad = (opts) => { trackTool("squad"); return squadScreen(app, opts); };
routes.error = (err) => errorScreen(app, err);

// Cualquier fallo que nadie atrape tambien acaba en la pantalla de error (salvo avisos del navegador sin importancia).
// Errores de script sin atrapar (no los de carga de imagenes/fuentes, que no llegan aqui con ``error``).
window.addEventListener("error", (event) => {
  if (!event.error || /ResizeObserver loop/i.test(String(event.message))) return;
  stopAllLoading();
  errorScreen(app, event.error);
});
window.addEventListener("unhandledrejection", (event) => { event.preventDefault(); stopAllLoading(); errorScreen(app, event.reason); });

/** Build que trae el enlace "Load build through activity" del bot: ``custom_id`` (lo documentado por Discord) o ``?squadcode=``.
 *  Devuelve la build, ``null`` si no hay enlace de build, o ``false`` si hay un codigo con forma de squadcode que no se pudo leer.
 *  Un valor que no parece un squadcode (Discord puede rellenar ``custom_id`` por su cuenta al abrir la Activity) se ignora. */
function linkedBuild() {
  const params = new URLSearchParams(location.search);
  for (const raw of [sdk.customId, params.get("squadcode")]) {
    if (!raw || typeof raw !== "string") continue;
    try { return S.fromDecoded(decode(raw)); } catch { /* probar la siguiente fuente */ }
    if (/^[A-Za-z0-9_-]{24,}$/.test(raw)) { console.warn("Squadcode no valido:", raw.slice(0, 40)); return false; }
    console.info("custom_id ignorado (no es un squadcode):", String(raw).slice(0, 40));
  }
  return null;
}

/** ID de Discord del enlace ``?referrer_id=`` (el SDK lo expone como ``referrerId``; se mira tambien la URL). Solo cifras. */
function referrerId() {
  const raw = sdk.referrerId ?? new URLSearchParams(location.search).get("referrer_id");
  return raw && /^\d{5,25}$/.test(String(raw)) ? String(raw) : null;
}

autoFitButtons();
loadTips();

// Los datos publicos no dependen de la sesion: se piden YA, mientras Discord autentica (antes iban uno tras otro y el
// movil esperaba la suma de todas las esperas). Los ``catch`` vacios solo evitan un "unhandledrejection" si el login
// falla antes; el error real se lanza mas abajo, al esperarlos con su mensaje de etapa.
const early = {
  colors: loadPrefixColors(),
  roster: getRoster(),
  weapons: fetchWeapons(),
  uniparts: fetchUniparts(),
  calc: fetchPublicJson("manifest/light_catalog.json"),
};
for (const promise of Object.values(early)) promise.catch(() => {});

(async () => {
  let stage = "";                                              // que se estaba haciendo si algo falla
  watchCompactMode();
  const stopLoading = startLoading({ delay: 0 });          // mientras Discord y el servidor responden
  try {
    stage = "Couldn't sign in with Discord.";
    const session = await login();
    setToken(session.token);
    state.user = session.user;
    stage = "Couldn't load the units list.";
    await early.colors;
    state.roster = sortRoster(await early.roster);
    stage = "Couldn't load the weapons and uniparts.";
    const [weapons, uniparts, calc] = await Promise.all([early.weapons, early.uniparts, early.calc]);
    state.weapons = weapons.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    state.weaponByUuid = new Map(state.weapons.map((w) => [w.uuid, w]));
    state.unipart = new Map(uniparts.map((u) => [u.uuid, u]));
    applyCharacterRules(calc, state.roster);
    state.calc = calc;
    stage = "";
    state.byUuid = new Map(state.roster.map((c) => [c.uuid, c]));
    const linked = linkedBuild();
    const referrer = referrerId();
    if (linked) {
      state.draft = linked;
      await routes.squad({ preview: true });      // el enlace de una build abre el modo vista previa
    } else if (referrer) {
      // Enlace de /profile: abre el perfil del jugador indicado. Si el enlace es el de TU propio ID, no se abre ningun perfil: menu principal.
      if (String(referrer) === String(state.user.id)) routes.home();
      else await routes.profile({ userId: String(referrer) });
    } else {
      routes.home();
      if (linked === false) toast("That build link isn't valid");
    }
    stopLoading();
    startLastWatch();
  } catch (err) {
    stopLoading();
    errorScreen(app, err, stage);
  }
})();
