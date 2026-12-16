// Telemetria anonima: lista blanca, autenticacion con Discord, freno por usuario y escritura en Upstash.
// Ejecutar: npm run test:telemetry
import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/t.js";
import { aggregate, hourKey, lastHourKeys, parseToolEvent, TOOLS } from "../shared/telemetryEvents.js";

const UPSTASH = "https://demo.upstash.io";
const USERS = { tokA: "1001", tokB: "1002", tokC: "1003", tokD: "1004", tokE: "1005", tokF: "1006", tokG: "1007", tokH: "1008" };

function mockRes() {
  const r = { code: null, headers: {}, body: null };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
function setEnv() {
  process.env.UPSTASH_REDIS_REST_URL = UPSTASH;
  process.env.UPSTASH_REDIS_REST_TOKEN = "up_tok";
}
/** fetch simulado: Discord (/users/@me) y Upstash. Devuelve las llamadas a Upstash. */
function mockNetwork({ upstash = () => ({ ok: true, status: 200 }) } = {}) {
  const calls = { discord: 0, upstash: [] };
  globalThis.fetch = async (url, init = {}) => {
    if (String(url).startsWith("https://discord.com/api/v10/users/@me")) {
      calls.discord++;
      const token = String(init.headers?.Authorization || "").replace("Bearer ", "");
      return USERS[token] ? { ok: true, status: 200, json: async () => ({ id: USERS[token], username: "x", avatar: null }) } : { ok: false, status: 401 };
    }
    if (String(url) === UPSTASH) {
      calls.upstash.push({ url, init });
      return upstash();
    }
    throw new Error(`fetch inesperado: ${url}`);
  };
  return calls;
}
const post = (token, body) => ({ method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body });

test("parseToolEvent acepta solo herramientas de la lista blanca", () => {
  for (const t of TOOLS) assert.deepEqual(parseToolEvent({ tool: t }), { tool: t });
  for (const bad of [{ tool: "admin" }, { tool: ["squad"] }, {}, null, [], "no json", "x".repeat(500)]) assert.equal(parseToolEvent(bad), null);
});

test("parseToolEvent descarta claves extra (userId, build, articulo...)", () => {
  assert.deepEqual(parseToolEvent({ tool: "squad", userId: "123", guildId: "9", article: "77" }), { tool: "squad" });
});

test("hourKey usa hora UTC y lastHourKeys da 24 claves distintas, la actual primero", () => {
  assert.equal(hourKey(new Date("2026-12-16T03:59:59Z")), "t:2026-12-16T03");
  const keys = lastHourKeys(24, new Date("2026-12-16T00:30:00Z"));
  assert.equal(new Set(keys).size, 24);
  assert.deepEqual([keys[0], keys[1], keys[23]], ["t:2026-12-16T00", "t:2026-12-15T23", "t:2026-12-15T01"]);
});

test("aggregate suma listas planas y objetos e ignora campos fuera de la lista blanca", () => {
  const totals = aggregate([
    { result: ["squad", "3", "calendar", "1"] }, { result: { squad: "2", profile: 4 } },
    { result: [] }, { result: null }, { result: ["hack", "999", "articles", "x"] },
  ]);
  assert.deepEqual(totals, { squad: 5, profile: 4, calendar: 1, articles: 0 });
});

test("handler: 405 si no es POST", async () => {
  const res = mockRes();
  await handler({ method: "GET", headers: {} }, res);
  assert.equal(res.code, 405);
  assert.equal(res.headers.Allow, "POST");
});

test("handler: sin variables de Upstash queda apagado (204, off) y no llama a nadie", async () => {
  delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const calls = mockNetwork();
  const res = mockRes();
  await handler(post("tokA", { tool: "squad" }), res);
  assert.equal(res.code, 204);
  assert.equal(res.headers["X-Telemetry"], "off");
  assert.equal(calls.discord + calls.upstash.length, 0);
});

test("handler: sin token de Discord -> 401 y no escribe", async () => {
  setEnv();
  const calls = mockNetwork();
  const res = mockRes();
  await handler(post(null, { tool: "squad" }), res);
  assert.equal(res.code, 401);
  assert.equal(calls.upstash.length, 0);
});

test("handler: token invalido -> 401 y no escribe", async () => {
  setEnv();
  const calls = mockNetwork();
  const res = mockRes();
  await handler(post("falso", { tool: "squad" }), res);
  assert.equal(res.code, 401);
  assert.equal(calls.upstash.length, 0);
});

test("handler: usuario valido -> un unico HINCRBY, sin ningun dato del usuario", async () => {
  setEnv();
  const calls = mockNetwork();
  const res = mockRes();
  await handler(post("tokB", { tool: "calendar", userId: "42", username: "pepe" }), res);
  assert.equal(res.code, 204);
  assert.equal(res.headers["X-Telemetry"], "sent");
  assert.equal(calls.upstash.length, 1);
  assert.equal(calls.upstash[0].init.headers.Authorization, "Bearer up_tok");
  const sent = calls.upstash[0].init.body;
  assert.deepEqual(JSON.parse(sent), ["HINCRBY", hourKey(), "calendar", 1]);
  for (const secret of ["1002", "42", "pepe", "tokB"]) assert.ok(!sent.includes(secret), `no debe viajar ${secret}`);
});

test("handler: herramienta fuera de la lista -> 400 y no escribe", async () => {
  setEnv();
  const calls = mockNetwork();
  const res = mockRes();
  await handler(post("tokC", { tool: "otra-cosa" }), res);
  assert.equal(res.code, 400);
  assert.equal(calls.upstash.length, 0);
});

test("handler: repeticiones del mismo usuario y herramienta en 2 s no cuentan; otra herramienta si", async () => {
  setEnv();
  const calls = mockNetwork();
  const r1 = mockRes(), r2 = mockRes(), r3 = mockRes();
  await handler(post("tokD", { tool: "squad" }), r1);
  await handler(post("tokD", { tool: "squad" }), r2);
  await handler(post("tokD", { tool: "profile" }), r3);
  assert.deepEqual([r1, r2, r3].map((r) => r.headers["X-Telemetry"]), ["sent", "throttled", "sent"]);
  assert.equal(calls.upstash.length, 2);
});

test("handler: si Upstash rechaza el token lo indica en X-Telemetry (y responde 204)", async () => {
  setEnv();
  mockNetwork({ upstash: () => ({ ok: false, status: 401 }) });
  const res = mockRes();
  await handler(post("tokE", { tool: "squad" }), res);
  assert.equal(res.code, 204);
  assert.equal(res.headers["X-Telemetry"], "up-401");
});

test("handler: si Upstash no responde, igualmente 204", async () => {
  setEnv();
  mockNetwork({ upstash: () => { throw new Error("caido"); } });
  const res = mockRes();
  await handler(post("tokF", { tool: "articles" }), res);
  assert.equal(res.code, 204);
  assert.equal(res.headers["X-Telemetry"], "error");
});

test("cliente trackTool: necesita sesion, valida la lista, evita dobles disparos y manda solo { tool }", async () => {
  const { setToken, trackTool } = await import("../src/core/api.js");
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, status: 204, json: async () => ({}) }; };
  trackTool("squad");                                   // sin token todavia: no hace nada
  assert.equal(calls.length, 0);
  setToken("tokG");
  trackTool("nope");                                    // fuera de la lista: no hace nada
  trackTool("squad");
  trackTool("squad");                                   // doble disparo: no cuenta
  trackTool("calendar");
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "/api/t");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, "Bearer tokG");
  assert.deepEqual(JSON.parse(calls[0].init.body), { tool: "squad" });
  assert.deepEqual(JSON.parse(calls[1].init.body), { tool: "calendar" });
});

test("cliente trackTool: si falla la red no lanza ni rechaza", async () => {
  const { setToken, trackTool } = await import("../src/core/api.js");
  setToken("tokH");
  globalThis.fetch = async () => { throw new Error("sin red"); };
  let unhandled = false;
  const onUnhandled = () => { unhandled = true; };
  process.once("unhandledRejection", onUnhandled);
  assert.doesNotThrow(() => trackTool("articles"));
  await new Promise((r) => setTimeout(r, 20));
  process.off("unhandledRejection", onUnhandled);
  assert.equal(unhandled, false);
});
