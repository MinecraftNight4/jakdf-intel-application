// Adaptador Vercel -> Cloudflare Pages Functions.
// Las funciones de api/ estan escritas al estilo Vercel/Node: handler(req, res) con req.query, req.body, res.status().json()...
// Cloudflare Pages quiere onRequest(context) -> Response. Este archivo convierte uno en otro SIN tocar api/, asi el mismo
// codigo sirve en los dos sitios (y Vercel sigue funcionando como respaldo).
//
// Uso (functions/api/<nombre>.js):
//   import handler, { config } from "../../api/<nombre>.js";
//   import { serve } from "../_lib/adapter.js";
//   export const onRequest = serve(handler, config);

const NO_BODY = new Set([101, 204, 205, 304]);

/** Cabecera Cache-Control -> segundos de ``s-maxage`` (0 si la respuesta no se puede guardar en el CDN). */
function sharedMaxAge(headers) {
  const value = String(headers.get("cache-control") || "").toLowerCase();
  if (!value || /\b(private|no-store|no-cache)\b/.test(value)) return 0;
  return Number(/\bs-maxage=(\d+)/.exec(value)?.[1] || 0);
}

/** ``process.env`` existe en Node/Vercel; aqui se rellena con las variables del proyecto (Settings -> Variables and Secrets). */
function loadEnv(env) {
  const g = globalThis;
  g.process ??= { env: {} };
  g.process.env ??= {};
  for (const [key, value] of Object.entries(env || {})) if (typeof value === "string") g.process.env[key] = value;
}

function makeResponse() {
  const headers = new Headers();
  const state = { status: 200, body: null, ended: false };
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const end = (data) => {
    if (state.ended) return res;
    state.ended = true;
    if (data !== undefined && data !== null) state.body = data;
    finish();
    return res;
  };
  const res = {
    get statusCode() { return state.status; },
    set statusCode(value) { state.status = value; },
    get headersSent() { return state.ended; },
    setHeader(name, value) { headers.set(name, Array.isArray(value) ? value.join(", ") : String(value)); return res; },
    getHeader(name) { return headers.get(name) ?? undefined; },
    removeHeader(name) { headers.delete(name); return res; },
    status(code) { state.status = code; return res; },
    json(value) { if (!headers.has("content-type")) headers.set("content-type", "application/json; charset=utf-8"); return end(JSON.stringify(value)); },
    send(value) {
      if (value !== null && typeof value === "object" && !(value instanceof Uint8Array) && !(value instanceof ArrayBuffer)) return res.json(value);
      return end(value);
    },
    end,
  };
  return { res, headers, state, done };
}

async function readRaw(request) {
  const chunks = [];
  if (request.body) for await (const chunk of request.body) chunks.push(chunk);
  return chunks;
}

export function serve(handler, config = {}) {
  const rawBody = config?.api?.bodyParser === false;      // p. ej. api/share.js lee el cuerpo por trozos

  return async function onRequest(context) {
    const { request, env, waitUntil } = context;
    loadEnv(env);

    const url = new URL(request.url);
    const cacheable = request.method === "GET";
    const cache = cacheable && typeof caches !== "undefined" ? caches.default : null;
    if (cache) {
      const hit = await cache.match(request);
      if (hit) {                                           // como el CDN de Vercel: una respuesta con s-maxage no vuelve a la funcion
        const original = hit.headers.get("x-original-cache-control");
        const out = new Response(hit.body, hit);
        out.headers.delete("x-original-cache-control");
        if (original) out.headers.set("cache-control", original);   // el navegador ve la cabecera real, no la de la copia
        return out;
      }
    }

    const req = {
      method: request.method,
      url: url.pathname + url.search,
      headers: Object.fromEntries(request.headers),         // los nombres ya vienen en minuscula
      query: Object.fromEntries(url.searchParams),
      body: undefined,
    };
    if (request.method !== "GET" && request.method !== "HEAD") {
      if (rawBody) {
        const chunks = await readRaw(request);
        req[Symbol.asyncIterator] = async function* () { yield* chunks; };
      } else {
        const text = await request.text();
        const type = String(request.headers.get("content-type") || "");
        if (/json/i.test(type)) { try { req.body = text ? JSON.parse(text) : undefined; } catch { req.body = undefined; } }
        else req.body = text;
      }
    }

    const { res, headers, state, done } = makeResponse();
    try {
      await Promise.race([Promise.resolve(handler(req, res)).then(() => res.end()), done]);
      await done;
    } catch (error) {
      console.error("function error:", error);
      return new Response(JSON.stringify({ error: "Internal error" }), { status: 500, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }

    const noBody = NO_BODY.has(state.status) || request.method === "HEAD";
    const response = new Response(noBody ? null : state.body, { status: state.status, headers });

    const seconds = cache && state.status === 200 ? sharedMaxAge(headers) : 0;
    if (seconds > 0) {
      const stored = new Response(response.clone().body, response);
      stored.headers.set("x-original-cache-control", headers.get("cache-control"));
      stored.headers.set("cache-control", `public, max-age=${seconds}`);   // la Cache API de Cloudflare solo mira la cabecera de la copia
      waitUntil(cache.put(request, stored));
    }
    return response;
  };
}
