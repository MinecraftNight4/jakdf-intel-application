// 0.5.9: fotos de perfil (API de terceros + respaldo). Ejecutar: npm run test:avatar
import test from "node:test";
import assert from "node:assert/strict";
import { pfpUrl, avatarSources, defaultAvatarUrl } from "../src/core/user.js";

const ID = "123456789012345678";

test("pfpUrl: directa fuera de Discord y por /pfp dentro", () => {
  assert.equal(pfpUrl(ID, false), `https://avatar-cyan.vercel.app/api/pfp/${ID}/image`);
  assert.equal(pfpUrl(ID, true), `/.proxy/pfp/api/pfp/${ID}/image`);
});

test("pfpUrl: rechaza ids no numericos", () => {
  for (const bad of ["", "abc", "../x", "1/2", null, undefined, "12"]) assert.equal(pfpUrl(bad, false), null);
});

test("avatarSources: orden API -> hash -> por defecto", () => {
  const s = avatarSources(ID, "abcd", { withDefault: true, inside: false });
  assert.equal(s.length, 3);
  assert.match(s[0], /avatar-cyan\.vercel\.app/);
  assert.equal(s[1], `https://cdn.discordapp.com/avatars/${ID}/abcd.png?size=128`);
  assert.equal(s[2], defaultAvatarUrl(ID));
  assert.equal(avatarSources(ID, null, { inside: false }).length, 1);
  assert.deepEqual(avatarSources("x", "abcd", { inside: false }), []);
});
