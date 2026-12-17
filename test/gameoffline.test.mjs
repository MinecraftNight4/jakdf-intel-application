// game_offline de last.json: fondo de aviso y carrusel reducido a tweet_latest.
// Ejecutar: npm run test:offline
import test from "node:test";
import assert from "node:assert/strict";
import { gameOfflineSince, whenOffline } from "../shared/gameOffline.js";
import { slidesFrom } from "../api/news-desk.js";
import { parseNews } from "../api/news.js";
import { setGameOffline } from "../src/ui/outage.js";

const item = (n, extra = {}) => ({ entry: String(n), text: `[X] item ${n}`, http: `https://example.com/${n}`, item_expire: 0, ...extra });
const LIST = { tweet_latest: item(1), event_latest: item(2), banner_latest: item(3), article_latest: item(4) };
const NOW = 1_800_000_000;

test("gameOfflineSince: solo numeros positivos", () => {
  assert.equal(gameOfflineSince({ game_offline: 1_799_999_000 }), 1_799_999_000);
  assert.equal(gameOfflineSince({ game_offline: 1_799_999_000_000 }), 1_799_999_000);   // milisegundos
  for (const bad of [undefined, null, 0, -5, "", "abc", NaN, {}]) assert.equal(gameOfflineSince({ game_offline: bad }), 0);
  assert.equal(gameOfflineSince({}), 0);
  assert.equal(gameOfflineSince(null), 0);
});

test("news-desk: sin game_offline salen todas las noticias", () => {
  assert.deepEqual(slidesFrom({ news_list: LIST }).map((s) => s.id), ["1", "2", "3", "4"]);
});

test("news-desk: con game_offline solo tweet_latest", () => {
  const slides = slidesFrom({ game_offline: NOW, news_list: LIST });
  assert.deepEqual(slides.map((s) => s.id), ["1"]);
});

test("news-desk: con game_offline y sin tweet no queda nada (ni otras noticias)", () => {
  const { tweet_latest, ...rest } = LIST;
  assert.deepEqual(slidesFrom({ game_offline: NOW, news_list: rest }), []);
  assert.deepEqual(slidesFrom({ game_offline: NOW, news_list: { tweet_latest: null, ...rest } }), []);
});

test("news-desk: el tweet caducado tampoco se muestra", () => {
  const list = { ...LIST, tweet_latest: item(1, { item_expire: 5 }) };
  assert.deepEqual(slidesFrom({ game_offline: NOW, news_list: list }), []);
});

test("news-desk: news_list como lista no permite identificar el tweet", () => {
  assert.deepEqual(slidesFrom({ game_offline: NOW, news_list: Object.values(LIST) }), []);
  assert.equal(slidesFrom({ news_list: Object.values(LIST) }).length, 4);
});

test("/api/news (parseNews) aplica la misma regla", () => {
  assert.equal(parseNews({ news_list: LIST }, NOW).length, 4);
  assert.deepEqual(parseNews({ game_offline: NOW, news_list: LIST }, NOW).map((i) => i.kind), ["tweet_latest"]);
});

test("whenOffline no toca nada si no hay caida", () => {
  const entries = Object.entries(LIST);
  assert.equal(whenOffline(entries, 0), entries);
});

test("setGameOffline pone y quita la marca del fondo", () => {
  const root = { dataset: {} };
  assert.equal(setGameOffline(NOW, root), true);
  assert.equal(root.dataset.gameOffline, String(NOW));
  assert.equal(setGameOffline(0, root), false);
  assert.equal("gameOffline" in root.dataset, false);
  setGameOffline(NOW, root);
  setGameOffline(undefined, root);
  assert.equal("gameOffline" in root.dataset, false);
});

test("/api/news-desk responde offline con el valor de last.json", async () => {
  const last = { game_offline: 1_799_999_000, news_list: LIST };
  const index = { __date: "17/12/2026", articles: [] };
  globalThis.fetch = async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("last.json") ? last : index), text: async () => "" });
  const { default: handler } = await import("../api/news-desk.js?fresh");
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: "GET", query: {} }, res);
  assert.equal(res.code, 200);
  assert.equal(res.body.offline, 1_799_999_000);
  assert.deepEqual(res.body.slides.map((s) => s.id), ["1"]);
});
