// 0.5.8: articulos por fecha, noticia del carrusel -> ventana, aviso de game_offline cada 30 min.
// Ejecutar: npm run test:ui
import test from "node:test";
import assert from "node:assert/strict";
import { isArticleSlide } from "../shared/newsSlides.js";
import { MSG_OFFLINE, MSG_ONLINE, transitionMessage } from "../shared/gameOffline.js";

test("isArticleSlide: articulos oficiales si, tweets no", () => {
  assert.equal(isArticleSlide({ id: "1004560", url: "https://info.kj8-thegame.com/news/1004560?language=en" }), true);
  assert.equal(isArticleSlide({ id: "2133415640488890838", url: "https://x.com/kj8_TheGame_EN/status/2133415640488890838" }), false);
  assert.equal(isArticleSlide({ id: "1004560", url: "https://x.com/news/999" }), false);       // id distinto al del enlace
  assert.equal(isArticleSlide({ id: "abc", url: "nope" }), false);
  assert.equal(isArticleSlide(null), false);
});

test("transitionMessage: avisa solo cuando game_offline cambia", () => {
  assert.equal(transitionMessage(0, 1_800_000_000), MSG_OFFLINE);
  assert.equal(transitionMessage(1_800_000_000, 0), MSG_ONLINE);
  assert.equal(transitionMessage(0, 0), null);
  assert.equal(transitionMessage(1_800_000_000, 1_800_000_500), null);
});

test("/api/news-desk: articulos de mas nuevo a mas viejo", async () => {
  const index = { __date: "x", articles: [
    { id: "10", title: "old", posted: 100 }, { id: "12", title: "newest", posted: 300 },
    { id: "11", title: "mid", posted: 200 }, { id: "13", title: "same time, higher id", posted: 300 }] };
  globalThis.fetch = async (url) => ({ ok: true, status: 200, json: async () => (String(url).endsWith("last.json") ? { news_list: {} } : index), text: async () => "" });
  const { default: handler } = await import("../api/news-desk.js?order");
  const res = { setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: "GET", query: {} }, res);
  assert.deepEqual(res.body.articles.map((a) => a.id), ["13", "12", "11", "10"]);
});
