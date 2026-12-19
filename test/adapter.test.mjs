// Pruebas del adaptador Vercel -> Cloudflare (functions/_lib/adapter.js), sin red ni wrangler.
import assert from "node:assert/strict";
import { serve } from "../functions/_lib/adapter.js";

const ctx = (url, init = {}, env = {}) => {
  const pending = [];
  return { context: { request: new Request(`https://x.test${url}`, init), env, waitUntil: (p) => pending.push(p) }, pending };
};
const run = async (handler, url, init, env, config) => { const { context, pending } = ctx(url, init, env); const r = await serve(handler, config)(context); await Promise.all(pending); return r; };

// 1. json + status + query + variables de entorno
let r = await run((req, res) => res.status(201).json({ q: req.query.a, env: process.env.FOO, m: req.method }), "/api/x?a=1", {}, { FOO: "bar" });
assert.equal(r.status, 201);
assert.deepEqual(await r.json(), { q: "1", env: "bar", m: "GET" });
assert.match(r.headers.get("content-type"), /json/);

// 2. cuerpo JSON y cabeceras en minuscula
r = await run((req, res) => res.status(200).json({ body: req.body, auth: req.headers.authorization }), "/api/x", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer t" }, body: '{"code":"abc"}' });
assert.deepEqual(await r.json(), { body: { code: "abc" }, auth: "Bearer t" });

// 3. cuerpo de texto (como sendBeacon) llega como string; JSON roto no rompe
r = await run((req, res) => res.status(200).json({ body: req.body }), "/api/x", { method: "POST", headers: { "Content-Type": "text/plain" }, body: '{"tool":"squad"}' });
assert.deepEqual(await r.json(), { body: '{"tool":"squad"}' });
r = await run((req, res) => res.status(200).json({ body: req.body ?? null }), "/api/x", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{roto" });
assert.deepEqual(await r.json(), { body: null });

// 4. 204 sin cuerpo y cabeceras propias
r = await run((req, res) => { res.setHeader("X-Telemetry", "sent"); return res.status(204).end(); }, "/api/t", { method: "POST", body: "{}" });
assert.equal(r.status, 204); assert.equal(r.headers.get("x-telemetry"), "sent"); assert.equal(await r.text(), "");

// 5. cuerpo en bruto (api/share.js): se lee por trozos con for await
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
r = await run(async (req, res) => { const parts = []; for await (const c of req) parts.push(...c); return res.status(200).json({ bytes: parts }); }, "/api/share", { method: "POST", body: png }, {}, { api: { bodyParser: false } });
assert.deepEqual((await r.json()).bytes, [...png]);

// 6. handler que nunca responde explicitamente: termina igual (200 vacio); handler que lanza: 500
r = await run(async () => {}, "/api/x"); assert.equal(r.status, 200);
const quiet = console.error; console.error = () => {};
r = await run(() => { throw new Error("boom"); }, "/api/x"); console.error = quiet;
assert.equal(r.status, 500);

// 7. HEAD no lleva cuerpo; end(Uint8Array) conserva los bytes
r = await run((req, res) => res.status(200).end("hola"), "/api/x", { method: "HEAD" }); assert.equal(await r.text(), "");
r = await run((req, res) => res.status(200).end(png), "/api/x"); assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [...png]);

// 8. Cache API: solo respuestas 200 publicas con s-maxage, y la segunda peticion no entra en la funcion
const store = new Map();
globalThis.caches = { default: {
  match: async (req) => store.get(req.url)?.clone(),
  put: async (req, res) => { store.set(req.url, res); },
} };
let calls = 0;
const cached = (req, res) => { calls++; res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=240"); return res.status(200).json({ n: calls }); };
await run(cached, "/api/news"); r = await run(cached, "/api/news");
assert.equal(calls, 1); assert.deepEqual(await r.json(), { n: 1 });
assert.equal(r.headers.get("cache-control"), "public, s-maxage=120, stale-while-revalidate=240");   // el acierto devuelve la cabecera original
assert.equal(r.headers.get("x-original-cache-control"), null);
assert.equal(store.get("https://x.test/api/news").headers.get("cache-control"), "public, max-age=120");
for (const header of ["private, no-store", "public, s-maxage=0", "no-store"]) {
  store.clear(); calls = 0;
  const h = (req, res) => { calls++; res.setHeader("Cache-Control", header); return res.status(200).json({}); };
  await run(h, "/api/p"); await run(h, "/api/p"); assert.equal(calls, 2, header);
}
store.clear(); calls = 0;
const err = (req, res) => { calls++; res.setHeader("Cache-Control", "public, s-maxage=60"); return res.status(502).json({}); };
await run(err, "/api/e"); await run(err, "/api/e"); assert.equal(calls, 2);                // los errores no se guardan
store.clear(); calls = 0;
await run(cached, "/api/x", { method: "POST", body: "{}" }); await run(cached, "/api/x", { method: "POST", body: "{}" }); assert.equal(calls, 2);   // POST nunca

console.log("OK: adaptador Cloudflare (8 grupos)");
