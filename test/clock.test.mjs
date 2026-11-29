import assert from "node:assert/strict";
import { RESETS, formatResetTime, nextReset } from "../src/japanClock.js";
import { charColor, DEFAULT_DAMAGE_COLORS } from "../src/state.js";

// 2026-11-29 07:30 JST = 2026-11-28 22:30 UTC (sabado 28 en UTC, domingo 29 en Japon)
const now = Date.UTC(2026, 10, 28, 22, 30);
const [activity, banner, weekly] = RESETS;
assert.equal(formatResetTime(nextReset(now, activity.hour, activity.weekday)), "Mon 04:00 JST");
assert.equal(formatResetTime(nextReset(now, banner.hour, banner.weekday)), "Sun 12:00 JST");
assert.equal(formatResetTime(nextReset(now, weekly.hour, weekly.weekday)), "Mon 04:00 JST");
// justo despues del reinicio semanal -> el del lunes siguiente
const afterWeekly = Date.UTC(2026, 10, 29, 19, 0);   // lunes 30 04:00 JST = domingo 29 19:00 UTC
assert.equal(nextReset(afterWeekly, 4, 1), Date.UTC(2026, 11, 6, 19, 0));
// hora local (zona del proceso): mismo instante, formato "Dia HH:MM zona"
assert.match(formatResetTime(nextReset(now, 4, 1), true), /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d\d:\d\d \S+$/);
// colores: el PRIMER tipo conocido manda
assert.equal(charColor({ element: ["fire"], damage_type: ["slash"] }), DEFAULT_DAMAGE_COLORS.fire);
assert.equal(charColor({ element: [], damage_type: ["blunt", "slash"] }), DEFAULT_DAMAGE_COLORS.blunt);
assert.equal(charColor({ damage_type: ["unknown", "Pierce"] }), DEFAULT_DAMAGE_COLORS.pierce);
assert.equal(charColor({ damage_type: [] }, "#123456"), "#123456");
console.log("clock/colors OK");
