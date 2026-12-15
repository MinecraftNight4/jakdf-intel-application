import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/t.js';
import { parseToolEvent, TOOLS } from '../shared/telemetryEvents.js';

function mockRes() {
  const r = { status_: null, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = (c) => { r.status_ = c; return r; };
  r.end = () => r;
  return r;
}

test('parseToolEvent acepta solo herramientas de la lista blanca', () => {
  for (const t of TOOLS) assert.deepEqual(parseToolEvent({ tool: t }), { event: 'tool_opened', props: { tool: t } });
  assert.equal(parseToolEvent({ tool: 'admin' }), null);
  assert.equal(parseToolEvent({ tool: ['squad'] }), null);
  assert.equal(parseToolEvent({}), null);
  assert.equal(parseToolEvent(null), null);
  assert.equal(parseToolEvent([]), null);
  assert.equal(parseToolEvent('no json'), null);
  assert.equal(parseToolEvent('x'.repeat(500)), null);
});

test('parseToolEvent descarta claves extra (userId, build, artículo...)', () => {
  const ev = parseToolEvent({ tool: 'squad', userId: '123', guildId: '9', build: 'abc' });
  assert.deepEqual(ev.props, { tool: 'squad' });
});

test('handler: reenvía a PostHog un evento anónimo y sin datos extra', async () => {
  process.env.POSTHOG_KEY = 'phc_test';
  delete process.env.POSTHOG_HOST;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true }; };
  const res = mockRes();
  await handler({ method: 'POST', body: { tool: 'calendar', userId: '42' } }, res);
  assert.equal(res.status_, 204);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://us.i.posthog.com/i/v0/e/');
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.event, 'tool_opened');
  assert.equal(sent.distinct_id, 'anon');
  assert.equal(sent.properties.$process_person_profile, false);
  assert.equal(sent.properties.$geoip_disable, true);
  assert.equal(sent.properties.tool, 'calendar');
  assert.ok(!JSON.stringify(sent).includes('42'), 'no debe viajar el userId');
});

test('handler: 400 si el evento no es válido y no llama a PostHog', async () => {
  process.env.POSTHOG_KEY = 'phc_test';
  let n = 0;
  globalThis.fetch = async () => { n++; return { ok: true }; };
  const res = mockRes();
  await handler({ method: 'POST', body: { tool: 'otra-cosa' } }, res);
  assert.equal(res.status_, 400);
  assert.equal(n, 0);
});

test('handler: 405 si no es POST', async () => {
  const res = mockRes();
  await handler({ method: 'GET' }, res);
  assert.equal(res.status_, 405);
  assert.equal(res.headers.Allow, 'POST');
});

test('handler: sin POSTHOG_KEY la telemetría queda apagada (204, sin red)', async () => {
  delete process.env.POSTHOG_KEY;
  let n = 0;
  globalThis.fetch = async () => { n++; };
  const res = mockRes();
  await handler({ method: 'POST', body: { tool: 'squad' } }, res);
  assert.equal(res.status_, 204);
  assert.equal(n, 0);
});

test('handler: si PostHog falla, igualmente responde 204', async () => {
  process.env.POSTHOG_KEY = 'phc_test';
  process.env.POSTHOG_HOST = 'https://eu.i.posthog.com/';
  let url;
  globalThis.fetch = async (u) => { url = u; throw new Error('caído'); };
  const res = mockRes();
  await handler({ method: 'POST', body: { tool: 'profile' } }, res);
  assert.equal(res.status_, 204);
  assert.equal(url, 'https://eu.i.posthog.com/i/v0/e/');
});
