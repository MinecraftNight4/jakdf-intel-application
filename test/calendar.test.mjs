import assert from "node:assert/strict";
import { barColor, barSpan, buildWeeks, normalize, weekStart } from "../src/calendarModel.js";

const now = new Date(2026, 10, 30, 15, 0).getTime();            // lunes 30/11/2026, hora local
const weeks = buildWeeks(now);
assert.equal(weeks.length, 6);
assert.equal(new Date(weeks[0].start).getDay(), 1);              // empieza en lunes
assert.equal(weekStart(now), weeks[1].start);                    // la semana actual es la segunda
assert.equal(weeks[0].days.length, 7);
assert.equal(weeks[5].end - weeks[0].start > 40 * 86_400_000, true);

const json = { calendar: {
  gacha: [{ read_uuid: "g1", read_name: "BANNER", list_unit: ["u1"], banner_start: 1796000000, banner_end: 1796900000, event_end: 0, store_end: 1797000000 }],
  event: [{ article_uuid: "e1", article_name: "RAID", start_date: -1, expire_date: 1796800000, extra_date: [], extra_text: "WOLF β" },
          { article_uuid: "e2", article_name: "OLD", start_date: 1, expire_date: 2, extra_date: [], extra_text: "" }] } };
const items = normalize(json, 1795000000 * 1000);
assert.deepEqual(items.map((i) => i.id), ["e1", "g1"]);          // e2 ya termino; sin inicio va primero
assert.equal(items[1].ext, 1797000000 * 1000);
assert.equal(barColor(items[0]), barColor({ ...items[0] }));
assert.notEqual(barColor(items[0]), barColor(items[1]));
const span = barSpan(items[1], 1795900000 * 1000, 1797100000 * 1000);
assert.ok(span.left > 0 && span.left < 0.2 && span.extWidth > 0);
assert.equal(barSpan(items[1], 1800000000 * 1000, 1801000000 * 1000), null);
assert.equal(barSpan(items[0], 1795900000 * 1000, 1797100000 * 1000).openStart, true);
console.log("calendar ok");
