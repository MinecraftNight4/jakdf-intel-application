// POST /api/token  { code }  ->  { access_token }
// El "code" lo da Discord al abrir la Activity; aqui se cambia por un token usando el client secret (que nunca sale del servidor).
export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const code = req.body && req.body.code;
  if (typeof code !== "string" || !code) return res.status(400).json({ error: "Falta el code" });

  // Diagnostico seguro: nunca registrar ni devolver el client secret ni el codigo OAuth.
  const clientId = req.env?.DISCORD_CLIENT_ID || process.env.DISCORD_CLIENT_ID;
  const clientSecret = req.env?.DISCORD_CLIENT_SECRET || process.env.DISCORD_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    console.error("[OAuth] Faltan credenciales en el entorno Runtime", {
      clientIdPresent: Boolean(clientId),
      clientSecretPresent: Boolean(clientSecret),
    });
    return res.status(500).json({
      error: "OAuth server configuration error",
      detail: "missing_credentials",
    });
  }

  const reply = await fetch("https://discord.com/api/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "authorization_code",
      code,
    }),
  });
  if (!reply.ok) {
    // Discord suele devolver error y error_description. Registrar solo esos campos:
    // nunca registrar el codigo OAuth, el client secret ni el cuerpo completo.
    const raw = await reply.text();
    let failure = {};
    try {
      failure = JSON.parse(raw);
    } catch {
      // La respuesta puede no ser JSON; no se registra el cuerpo sin filtrar.
    }
    const providerError = String(failure.error || `http_${reply.status}`).slice(0, 100);
    const description = String(failure.error_description || "").slice(0, 300);
    console.error("[OAuth] Discord rechazo el intercambio del codigo", {
      status: reply.status,
      error: providerError,
      description,
    });
    return res.status(502).json({
      error: "Discord rechazo el codigo",
      detail: providerError,
    });
  }
  const { access_token } = await reply.json();
  return res.status(200).json({ access_token });
}
