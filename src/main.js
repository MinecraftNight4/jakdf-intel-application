import { unzlibSync, zlibSync } from "fflate";
import { configureZlib, decode } from "../shared/squadCodec.js";
import { getRoster, setToken } from "./api.js";
import { login, sdk } from "./discord.js";
import { autoFitButtons } from "./btnfit.js";
import { h, mount } from "./dom.js";
import { loadTips, startLoading, stopAllLoading } from "./loading.js";
import { errorScreen } from "./screens/error.js";
import { homeScreen } from "./screens/home.js";
import { profileEditScreen, profileScreen } from "./screens/profile.js";
import { squadScreen } from "./screens/squad.js";
import { loadPrefixColors, routes, sortRoster, state } from "./state.js";
import * as S from "./squadState.js";
import { toast } from "./ui.js";
import "./styles.css";

configureZlib({ deflate: (b) => zlibSync(b, { level: 9 }), inflate: (b) => unzlibSync(b) });

// Discord (movil) dibuja su propia barra (canal + Leave) encima de la Activity: hay que dejar margen arriba.
const platform = new URLSearchParams(location.search).get("platform") || "desktop";
document.documentElement.dataset.platform = platform;

const app = document.getElementById("app");
routes.home = () => homeScreen(app);
routes.profile = (opts) => profileScreen(app, opts);
routes.profileEdit = () => profileEditScreen(app);
routes.squad = (opts) => squadScreen(app, opts);
routes.error = (err) => errorScreen(app, err);

// Cualquier fallo que nadie atrape tambien acaba en la pantalla de error (salvo avisos del navegador sin importancia).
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

autoFitButtons();
loadTips();

(async () => {
  const stopLoading = startLoading({ delay: 0 });          // mientras Discord y el servidor responden
  try {
    const session = await login();
    setToken(session.token);
    state.user = session.user;
    await loadPrefixColors();
    state.roster = sortRoster(await getRoster());
    state.byUuid = new Map(state.roster.map((c) => [c.uuid, c]));
    const linked = linkedBuild();
    if (linked) {
      state.draft = linked;
      await routes.squad();
    } else {
      routes.home();
      if (linked === false) toast("That build link isn't valid");
    }
    stopLoading();
  } catch (err) {
    stopLoading();
    errorScreen(app, err);
  }
})();
