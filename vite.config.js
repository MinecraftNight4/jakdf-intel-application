import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// Identificador del build: el commit que Vercel o Cloudflare Pages esta construyendo; en local, la fecha/hora (UTC). Se muestra junto a la
// version para comprobar de un vistazo que el despliegue que ves es el ultimo.
const commit = (process.env.CF_PAGES_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || "").slice(0, 7);
const build = commit || `dev-${new Date().toISOString().slice(5, 16).replace(/[-:T]/g, "")}`;

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version), __APP_BUILD__: JSON.stringify(build) },
  build: { target: "es2022" },        // BigInt y top-level await
});
