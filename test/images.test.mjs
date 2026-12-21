import assert from "node:assert/strict";
import test from "node:test";
import { assetSources, bustImages, withFallback } from "../src/core/remote.js";

test("primero la copia propia, despues jsDelivr y GitHub", () => {
  const [local, cdn, raw] = assetSources("weapons", 718005);
  assert.equal(local, "/units/weapons/718005.png");
  assert.ok(cdn.startsWith("https://cdn.jsdelivr.net/") && cdn.endsWith("/assets/weapons/718005.png"));
  assert.ok(raw.startsWith("https://raw.githubusercontent.com/") && raw.endsWith("/assets/weapons/718005.png"));
});

test("Clear cache solo cambia la URL propia", () => {
  bustImages();
  const [local, cdn, raw] = assetSources("characters", 1);
  assert.match(local, /\?v=\d+$/);
  assert.ok(!cdn.includes("?") && !raw.includes("?"));
});

test("si una fuente falla se prueba la siguiente", () => {
  let onError, failed = 0;
  const img = { addEventListener: (_, fn) => { onError = fn; } };
  withFallback(img, ["a", "b"], () => failed++);
  assert.equal(img.src, "a");
  onError();
  assert.equal(img.src, "b");
  assert.equal(failed, 0);
  onError();
  assert.equal(failed, 1);
});
