import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanNumber, createApp } from '../lib/app.js';
import { decodeSession, encodeSession } from '../lib/session-id.js';
import { createLimiter } from '../lib/limiter.js';

test('numbers', () => {
  assert.equal(cleanNumber('+94 77 123 4567'), '94771234567');
  assert.equal(cleanNumber('0771234567'), '94771234567');
  for (const bad of [undefined, '', 'abc', '12', ['94771234567'], {}]) assert.equal(cleanNumber(bad), null);
});
test('session id round trip', () => {
  const creds = JSON.stringify({ me: { id: '1@s.whatsapp.net' }, noiseKey: { private: { type: 'Buffer', data: 'AA==' } } });
  assert.equal(decodeSession(encodeSession(creds)), creds);
  assert.throws(() => decodeSession('abc#def'));
});
test('limiter', () => {
  let t = 0; const ok = createLimiter({ max: 2, windowMs: 100, now: () => t });
  assert.deepEqual([ok('a'), ok('a'), ok('a'), ok('b')], [true, true, false, true]);
  t = 200; assert.equal(ok('a'), true);
});
test('http api: missing number is a 400, jobs stay separate, no session leaks', async (t) => {
  const jobs = new Map(); let n = 0;
  const app = createApp({
    startPairing: async ({ number }) => { const j = { id: `j${++n}`, number, status: 'waiting', code: `CODE000${n}`, sock: 'secret', dir: '/x' }; jobs.set(j.id, j); return j; },
    getJob: (id) => jobs.get(id), limits: { ip: 3 },
  });
  const server = app.listen(0); t.after(() => server.close());
  await new Promise((r) => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (b) => fetch(`${url}/api/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  assert.equal((await post({})).status, 400);
  const a = await (await post({ number: '94771234567' })).json();
  const b = await (await post({ number: '94771234568' })).json();
  const ja = await (await fetch(`${url}/api/pair/${a.id}`)).json();
  const jb = await (await fetch(`${url}/api/pair/${b.id}`)).json();
  assert.notEqual(ja.code, jb.code);
  assert.deepEqual(Object.keys(ja).sort(), ['code', 'status']);
  await post({ method: 'qr' });
  assert.equal((await post({ method: 'qr' })).status, 429);
  assert.equal((await fetch(`${url}/`)).status, 200);
});
