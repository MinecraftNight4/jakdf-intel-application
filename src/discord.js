import { DiscordSDK } from "@discord/embedded-app-sdk";

const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;
export const sdk = new DiscordSDK(clientId);

/** Abre sesion con Discord. Devuelve { token, user } (user: id, username, global_name, avatar). */
export async function login() {
  await sdk.ready();
  const { code } = await sdk.commands.authorize({
    client_id: clientId,
    response_type: "code",
    state: "",
    prompt: "none",
    scope: ["identify"],
  });
  const reply = await fetch("/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (!reply.ok) throw new Error("Could not sign in (the server rejected the Discord code)");
  const { access_token } = await reply.json();
  const auth = await sdk.commands.authenticate({ access_token });
  if (!auth) throw new Error("Discord rejected the authentication");
  return { token: access_token, user: auth.user };
}
