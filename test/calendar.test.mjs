import assert from "node:assert/strict";
import { barColor, barSpan, buildWeeks, fmtLong, isoWeek, normalize, readLast, timerText, visibleWeeks, weekCount, weekStart } from "../src/calendarModel.js";

const now = new Date(2026, 10, 30, 15, 0).getTime();            // lunes 30/11/2026, hora local
const weeks = buildWeeks(now);
assert.equal(weeks.length, 6);
assert.equal(new Date(weeks[0].start).getDay(), 1);              // empieza en lunes
assert.equal(weekStart(now), weeks[1].start);                    // la semana actual es la segunda
assert.equal(weeks[0].days.length, 7);
assert.equal(weeks[5].end - weeks[0].start > 40 * 86_400_000, true);

const T = (n) => n * 1000;
const json = { calendar: {
  gacha: [{ read_uuid: "g1", read_name: "BANNER", list_unit: ["u1"], banner_start: 1796000000, banner_end: 1796900000, event_end: 0, store_end: 1797000000 },
          { read_uuid: "g2", read_name: "WITH EVENT", list_unit: [], banner_start: 1796000000, banner_end: 1796900000, event_end: 1796500000, store_end: 1797000000 }],
  event: [{ article_uuid: "e1", article_name: "RAID", start_date: -1, expire_date: 1796800000, extra_date: [], extra_text: "WOLF β" },
          { article_uuid: "e2", article_name: "OLD", start_date: 1, expire_date: 2, extra_date: [], extra_text: "" }] } };
const items = normalize(json, T(1795000000));
assert.deepEqual(items.map((i) => i.id), ["e1", "g2", "g1"]);          // e2 ya termino; sin inicio va primero
const g1 = items.find((i) => i.id === "g1"), g2 = items.find((i) => i.id === "g2");
assert.equal(g1.end, T(1797000000)); assert.equal(g1.sep, T(1796900000));   // sin event_end: linea hasta store_end, separador banner_end
assert.equal(g2.end, T(1796900000)); assert.equal(g2.sep, T(1796500000));   // con event_end: hasta banner_end, separador event_end
assert.notEqual(barColor(items[0]), barColor(g1));
const span = barSpan(g1, T(1795900000), T(1797100000));
assert.ok(span.left > 0 && span.sepAt > 0.5 && span.sepAt < 1);
assert.equal(barSpan(g1, T(1800000000), T(1801000000)), null);
assert.equal(barSpan(items[0], T(1795900000), T(1797100000)).openStart, true);
assert.match(fmtLong(new Date(2026, 11, 4).getTime()), /^Friday, December 4 2026 00:00$/);
assert.equal(isoWeek(new Date(2026, 10, 30).getTime()), 49);
assert.deepEqual(visibleWeeks(0, 6), [0, 1, 2]); assert.deepEqual(visibleWeeks(5, 6), [3, 4, 5]); assert.deepEqual(visibleWeeks(2, 6), [1, 2, 3]);
assert.equal(timerText(T(100) + 3 * 86400000 + 4 * 3600000 + 60000, T(100)), "in 3d 4h");
const fut = readLast({ news_list: { a: { entry: "7", article_logo: "AAA" } }, calendar: { future: [{ article_uuid: "9", article_logo: "BBB", display_list: [{ timestamp: 5, text: "x" }, { timestamp: 9999999999, text: "y" }] }] } }, Date.now());
assert.equal(fut.logos["7"], "AAA"); assert.equal(fut.future.length, 1); assert.ok(fut.future[0].logo.startsWith("data:image/webp;base64,BBB"));
assert.equal(weekCount(now, [now + 20 * 86400000]) >= 5, true);
console.log("calendar ok");
