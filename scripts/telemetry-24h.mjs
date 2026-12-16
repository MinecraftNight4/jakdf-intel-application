// Muestra las herramientas mas abiertas en las ultimas 24 horas (o las que indiques).
//   UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_READONLY_TOKEN=... node scripts/telemetry-24h.mjs [horas]
// Recomendado: el token "Read Only" de Upstash. Cada ejecucion gasta 1 comando por hora consultada (24 por defecto).
import { lastHourKeys, aggregate } from "../shared/telemetryEvents.js";

const url = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_READONLY_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const hours = Math.min(Math.max(parseInt(process.argv[2], 10) || 24, 1), 168);

if (!url || !token) {
  console.error("Faltan UPSTASH_REDIS_REST_URL y UPSTASH_REDIS_REST_READONLY_TOKEN (o UPSTASH_REDIS_REST_TOKEN).");
  process.exit(1);
}

const keys = lastHourKeys(hours);
const reply = await fetch(`${url.replace(/\/+$/, "")}/pipeline`, {
  method: "POST",
  headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify(keys.map((key) => ["HGETALL", key])),
});
if (!reply.ok) {
  console.error(`Upstash respondio ${reply.status}`);
  process.exit(1);
}

const totals = aggregate(await reply.json());
const rows = Object.entries(totals).sort((a, b) => b[1] - a[1]);
const sum = rows.reduce((n, [, value]) => n + value, 0);
console.log(`Aperturas por herramienta, ultimas ${hours} h (total ${sum}):`);
for (const [tool, count] of rows) {
  const pct = sum ? ` (${Math.round((count / sum) * 100)}%)` : "";
  console.log(`  ${tool.padEnd(10)} ${String(count).padStart(6)}${pct}`);
}
