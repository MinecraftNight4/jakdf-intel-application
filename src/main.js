import { unzlibSync, zlibSync } from "fflate";
import { configureZlib, decode } from "../shared/squadCodec.js";
import { getRoster, setToken } from "./api.js";
import { login, sdk } from "./discord.js";
import { autoFitButtons } from "./btnfit.js";
import { h, mount } from "./dom.js";
import { loadTips, startLoading } from "./loading.js";
import { homeScreen } from "./screens/home.js";
import { profileEditScreen, profileScreen } from "./screens/profile.js";
import { squadScreen } from "./screens/squad.js";
import { routes, sortRoster, state } from "./state.js";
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

/** Build que trae el enlace "Load build through activity" del bot: ``custom_id`` (lo documentado por Discord) o ``?squadcode=``. */
function linkedBuild() {
  const raw = sdk.customId || new URLSearchParams(location.search).get("squadcode");
  if (!raw) return null;
  try { return S.fromDecoded(decode(raw)); } catch { return false; }
}

autoFitButtons();
loadTips();

(async () => {
  const stopLoading = startLoading({ delay: 0 });          // mientras Discord y el servidor responden
  try {
    const session = await login();
    setToken(session.token);
    state.user = session.user;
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
    console.error(err);
    mount(app, h("p", { class: "error" }, `No se pudo iniciar: ${err.message}`),
      h("p", { class: "hint" }, "Esta pagina solo funciona dentro de Discord (Activity)."));
  }
})();
