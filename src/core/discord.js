import { DiscordSDK } from "@discord/embedded-app-sdk";

const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;
export const sdk = new DiscordSDK(clientId);

/** Abre sesion con Discord. Devuelve { token, user } (user: id, username, global_name, avatar). */
export async function login() {
  await sdk.ready();
  let code;
  try {
    ({ code } = await sdk.commands.authorize({
      client_id: clientId,
      response_type: "code",
      state: "",
      prompt: "none",
      scope: ["identify"],
    }));
  } catch (err) {
    throw wrapped("Discord authorization failed", err);
  }
  const reply = await fetch("/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (!reply.ok) {
    const body = await reply.json().catch(() => ({}));
    throw new Error(`Could not sign in (the server rejected the Discord code${body.detail ? `: ${body.detail}` : `, HTTP ${reply.status}`})`);
  }
  const { access_token } = await reply.json();
  let auth;
  try {
    auth = await sdk.commands.authenticate({ access_token });
  } catch (err) {
    throw wrapped("Discord authentication failed", err);
  }
  if (!auth) throw new Error("Discord rejected the authentication");
  return { token: access_token, user: auth.user };
}

/** Error con contexto: el SDK de Discord suele lanzar objetos ({ code, message }) y no instancias de Error. */
function wrapped(context, err) {
  const detail = typeof err === "string" ? err : err?.message || err?.error || (err ? JSON.stringify(err) : "");
  const code = err && typeof err === "object" && err.code != null ? ` (code ${err.code})` : "";
  return new Error(`${context}${code}${detail ? `: ${detail}` : ""}`);
}

/** Avisa cuando Discord cambia el modo de la ventana: 0 = enfocada, 1 = minimizada (PiP), 2 = cuadricula. */
export async function watchLayoutMode(callback) {
  try {
    await sdk.subscribe("ACTIVITY_LAYOUT_MODE_UPDATE", (event) => callback(Number(event?.layout_mode)));
  } catch (err) {
    console.warn("No se pudo suscribir al modo de la ventana:", err);
  }
}
